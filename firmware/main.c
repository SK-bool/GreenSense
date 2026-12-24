/*
 * GreenSense - meten en schakelen via MQTT
 *
 * Draait op een Raspberry Pi Pico 2 W (of Pico W) met alle sensoren en relais:
 * - leest elke 5 seconden de sensoren uit en publiceert de waarden
 * - schakelt pomp, ventilator en lamp met de commando's "ON" en "OFF"
 * - verbindt opnieuw als wifi of MQTT wegvalt; alle relais gaan dan eerst uit
 *
 * De sensoren, relais en aansluitingen staan in channels.c.
 *
 * MQTT-voorbeeld van lwIP waarop dit gebaseerd is:
 * https://github.com/lwip-tcpip/lwip/blob/master/contrib/examples/mqtt/mqtt_example.c
 */
#include <stdio.h>
#include <string.h>

#include "channels.h"
#include "lwip/apps/mqtt.h"
#include "lwip/ip_addr.h"
#include "pico/cyw43_arch.h"
#include "pico/stdlib.h"

#define PUBLISH_INTERVAL_MS 5000
#define RECONNECT_INTERVAL_MS 5000
#define MQTT_KEEP_ALIVE_S 15

static mqtt_client_t *client;
static channel_t *incoming_channel;  // Kanaal van het bericht dat nu binnenkomt
static u32_t incoming_length;

static uint32_t now_ms(void) {
    return to_ms_since_boot(get_absolute_time());
}

static void stop_all(void) {
    for (int i = 0; i < CHANNEL_COUNT; i++) {
        actuator_stop(&channels[i].actuator);
        gpio_put(channels[i].relay_pin, 0);
    }
}

static void incoming_publish_cb(void *arg, const char *topic, u32_t total_length) {
    incoming_length = total_length;
    incoming_channel = NULL;
    for (int i = 0; i < CHANNEL_COUNT; i++) {
        if (strcmp(topic, channels[i].actuator_topic) == 0) incoming_channel = &channels[i];
    }
}

static void incoming_data_cb(void *arg, const u8_t *data, u16_t len, u8_t flags) {
    // Geldige commando's passen in een enkel fragment; langere berichten negeren we.
    if (!incoming_channel || !(flags & MQTT_DATA_FLAG_LAST) || len != incoming_length) return;

    command_t command = command_parse(data, len);
    if (command == COMMAND_INVALID) {
        printf("Onbekend commando genegeerd\n");
        return;
    }
    actuator_t *actuator = &incoming_channel->actuator;
    actuator_command(actuator, command, now_ms());
    gpio_put(incoming_channel->relay_pin, actuator->on);
    printf("%s: %s\n", incoming_channel->actuator_topic, actuator->on ? "aan" : "uit");
}

static void subscribe_cb(void *arg, err_t err) {
    const channel_t *channel = arg;
    printf("Abonneren op %s %s\n", channel->actuator_topic, err == ERR_OK ? "gelukt" : "mislukt");
}

static void connection_cb(mqtt_client_t *c, void *arg, mqtt_connection_status_t status) {
    if (status == MQTT_CONNECT_ACCEPTED) {
        printf("Verbonden met MQTT-broker\n");
        for (int i = 0; i < CHANNEL_COUNT; i++) {
            err_t err = mqtt_subscribe(c, channels[i].actuator_topic, 0, subscribe_cb, &channels[i]);
            if (err != ERR_OK) subscribe_cb(&channels[i], err);
        }
    } else {
        printf("MQTT-verbinding weg of geweigerd: %d\n", status);
        stop_all();
    }
}

static bool wifi_is_up(void) {
    cyw43_arch_lwip_begin();
    int status = cyw43_tcpip_link_status(&cyw43_state, CYW43_ITF_STA);
    cyw43_arch_lwip_end();
    return status == CYW43_LINK_UP;
}

static void connect_wifi(void) {
    const bool open = strlen(WIFI_PASSWORD) == 0;
    printf("Verbinden met wifi...\n");
    int result = cyw43_arch_wifi_connect_timeout_ms(
        WIFI_SSID, open ? NULL : WIFI_PASSWORD,
        open ? CYW43_AUTH_OPEN : CYW43_AUTH_WPA2_AES_PSK, 10000);
    if (result != 0) {
        printf("Wifi mislukt: %d\n", result);
        return;
    }
    // Zonder powersave blijft de verbinding met het access point van de Pi stabiel.
    cyw43_wifi_pm(&cyw43_state, CYW43_NO_POWERSAVE_MODE);
    printf("Verbonden met wifi\n");
}

static void connect_mqtt(const ip_addr_t *broker) {
    const struct mqtt_connect_client_info_t info = {
        .client_id = "greensense-pico",
        .keep_alive = MQTT_KEEP_ALIVE_S,
    };
    cyw43_arch_lwip_begin();
    err_t err = mqtt_client_connect(client, broker, MQTT_PORT, connection_cb, NULL, &info);
    cyw43_arch_lwip_end();
    if (err != ERR_OK && err != ERR_ISCONN) printf("MQTT verbinden mislukt: %d\n", err);
}

static void publish_measurement(const channel_t *channel) {
    float value;
    if (!channel->read(&value)) {
        printf("%s: meting mislukt, volgende poging over %d seconden\n", channel->sensor_topic,
               PUBLISH_INTERVAL_MS / 1000);
        return;
    }
    char message[16];
    snprintf(message, sizeof(message), "%.2f", value);

    cyw43_arch_lwip_begin();
    err_t err = mqtt_publish(client, channel->sensor_topic, message, strlen(message), 0, 0, NULL, NULL);
    cyw43_arch_lwip_end();
    printf("%s: %s%s\n", channel->sensor_topic, message, err == ERR_OK ? "" : " (niet verzonden)");
}

int main(void) {
    // Eerst alle relais uit, zodat er tijdens het opstarten niets aangaat.
    for (int i = 0; i < CHANNEL_COUNT; i++) {
        gpio_init(channels[i].relay_pin);
        gpio_put(channels[i].relay_pin, 0);
        gpio_set_dir(channels[i].relay_pin, GPIO_OUT);
    }

    stdio_init_all();

    sensors_init();

    if (cyw43_arch_init()) {
        printf("Wifi-initialisatie mislukt\n");
        return 1;
    }
    cyw43_arch_enable_sta_mode();

    ip_addr_t broker;
    client = mqtt_client_new();
    if (client == NULL || !ipaddr_aton(MQTT_BROKER, &broker)) {
        printf("MQTT-client of brokeradres ongeldig\n");
        return 1;
    }
    mqtt_set_inpub_callback(client, incoming_publish_cb, incoming_data_cb, NULL);

    absolute_time_t next_publish = get_absolute_time();
    absolute_time_t next_connect = get_absolute_time();

    while (true) {
        // De MQTT-callbacks draaien in een interrupt; het slot voorkomt dat ze hier tussendoor komen.
        cyw43_arch_lwip_begin();
        for (int i = 0; i < CHANNEL_COUNT; i++) {
            gpio_put(channels[i].relay_pin, actuator_tick(&channels[i].actuator, now_ms()));
        }
        bool connected = mqtt_client_is_connected(client);
        cyw43_arch_lwip_end();

        if (!wifi_is_up()) {
            cyw43_arch_lwip_begin();
            stop_all();
            mqtt_disconnect(client);
            cyw43_arch_lwip_end();
            connect_wifi();
        } else if (!connected && time_reached(next_connect)) {
            connect_mqtt(&broker);
            next_connect = make_timeout_time_ms(RECONNECT_INTERVAL_MS);
        } else if (connected && time_reached(next_publish)) {
            for (int i = 0; i < CHANNEL_COUNT; i++) publish_measurement(&channels[i]);
            next_publish = make_timeout_time_ms(PUBLISH_INTERVAL_MS);
        }
        sleep_ms(100);
    }
}
