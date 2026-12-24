/*
 * GreenSense controller - draait op de Raspberry Pi.
 *
 * Ontvangt metingen via MQTT, stuurt pomp, ventilator en groeilamp aan op basis
 * van drempelwaarden en slaat elke meting op in MariaDB.
 */
#include <mosquitto.h>
#include <mysql.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>

#include "regulator.h"

typedef struct {
    int sensor_id;  // Zelfde id's als in de tabel Sensor
    const char *name;
    const char *topics[2];
    const char *actuator_topic;
    const char *threshold_env;
    regulator_t regulator;
} channel_t;

static channel_t channels[] = {
    {0, "Temperatuur", {"pico/temp", "pico/temperature"}, "pico/fan", "TEMP_THRESHOLD",
     {.threshold = 25.0, .hysteresis = 1.0, .on_when_below = false}},
    {1, "Bodemvocht", {"pico/moisture"}, "pico/pump", "MOISTURE_THRESHOLD",
     {.threshold = 30.0, .hysteresis = 5.0, .on_when_below = true}},
    {2, "Licht", {"pico/light"}, "pico/lamp", "LIGHT_THRESHOLD",
     {.threshold = 300.0, .hysteresis = 50.0, .on_when_below = true}},
};
#define CHANNEL_COUNT (sizeof(channels) / sizeof(channels[0]))

static MYSQL *db;

static const char *env_or(const char *name, const char *fallback) {
    const char *value = getenv(name);
    return value && *value ? value : fallback;
}

static void db_close(void) {
    if (db) mysql_close(db);
    db = NULL;
}

static bool db_open(void) {
    if (db) return true;
    db = mysql_init(NULL);
    if (!db) return false;

    unsigned int timeout = 3;
    mysql_options(db, MYSQL_OPT_CONNECT_TIMEOUT, &timeout);
    if (!mysql_real_connect(db, env_or("DB_HOST", "localhost"), getenv("DB_USERNAME"),
                            getenv("DB_PASSWORD"), env_or("DB_DATABASE", "GreenSense"),
                            (unsigned int)atoi(env_or("DB_PORT", "3306")), NULL, 0)) {
        fprintf(stderr, "Database niet bereikbaar: %s\n", mysql_error(db));
        db_close();
        return false;
    }
    return true;
}

static void store_measurement(int sensor_id, double value) {
    if (!db_open()) return;

    // Beide waarden zijn getallen die wij zelf opmaken, dus er komt geen MQTT-tekst in de query.
    char query[160];
    snprintf(query, sizeof(query), "INSERT INTO Meting (meetwaarde, sensor_id) VALUES (%.2f, %d)",
             value, sensor_id);
    if (mysql_query(db, query)) {
        fprintf(stderr, "Opslaan mislukt: %s\n", mysql_error(db));
        db_close();  // Bij de volgende meting opnieuw verbinden
    }
}

static void on_connect(struct mosquitto *mosq, void *obj, int rc) {
    (void)obj;
    if (rc != 0) {
        fprintf(stderr, "MQTT geweigerd: %s\n", mosquitto_connack_string(rc));
        return;
    }
    for (size_t i = 0; i < CHANNEL_COUNT; i++) {
        for (size_t t = 0; t < 2 && channels[i].topics[t]; t++) {
            mosquitto_subscribe(mosq, NULL, channels[i].topics[t], 0);
        }
    }
    printf("Verbonden, wachten op metingen\n");
}

static channel_t *find_channel(const char *topic) {
    for (size_t i = 0; i < CHANNEL_COUNT; i++) {
        for (size_t t = 0; t < 2 && channels[i].topics[t]; t++) {
            if (strcmp(topic, channels[i].topics[t]) == 0) return &channels[i];
        }
    }
    return NULL;
}

static void on_message(struct mosquitto *mosq, void *obj, const struct mosquitto_message *msg) {
    (void)obj;
    channel_t *channel = find_channel(msg->topic);
    double value;
    if (!channel) return;
    if (msg->payloadlen < 0 || !parse_measurement(msg->payload, (size_t)msg->payloadlen, &value)) {
        fprintf(stderr, "Ongeldige meting op %s genegeerd\n", msg->topic);
        return;
    }

    // Bij elke meting het commando herhalen. Zo klopt de stand ook na een herstart van
    // dit programma of de Pico, en weet de pompbeveiliging dat de controller nog leeft.
    const bool on = regulator_update(&channel->regulator, value);
    mosquitto_publish(mosq, NULL, channel->actuator_topic, on ? 2 : 3, on ? "ON" : "OFF", 0, false);
    printf("%s: %.2f -> %s %s\n", channel->name, value, channel->actuator_topic, on ? "ON" : "OFF");

    store_measurement(channel->sensor_id, value);
}

int main(void) {
    setvbuf(stdout, NULL, _IOLBF, 0);

    if (!getenv("DB_USERNAME") || !getenv("DB_PASSWORD")) {
        fprintf(stderr, "Stel DB_USERNAME en DB_PASSWORD in (zie .env.example)\n");
        return 1;
    }
    for (size_t i = 0; i < CHANNEL_COUNT; i++) {
        const char *text = getenv(channels[i].threshold_env);
        if (text && !parse_measurement(text, strlen(text), &channels[i].regulator.threshold)) {
            fprintf(stderr, "%s is geen getal: %s\n", channels[i].threshold_env, text);
            return 1;
        }
    }

    mosquitto_lib_init();
    struct mosquitto *mosq = mosquitto_new("greensense_controller", true, NULL);
    if (!mosq) {
        fprintf(stderr, "Kon geen MQTT-client aanmaken\n");
        return 1;
    }
    mosquitto_connect_callback_set(mosq, on_connect);
    mosquitto_message_callback_set(mosq, on_message);

    const char *host = env_or("MQTT_HOST", "localhost");
    int rc;
    while ((rc = mosquitto_connect(mosq, host, 1883, 60)) != MOSQ_ERR_SUCCESS) {
        fprintf(stderr, "MQTT-broker niet bereikbaar: %s. Nieuwe poging over 5 seconden\n",
                mosquitto_strerror(rc));
        sleep(5);
    }

    rc = mosquitto_loop_forever(mosq, -1, 1);  // Verbindt zelf opnieuw
    fprintf(stderr, "Gestopt: %s\n", mosquitto_strerror(rc));

    db_close();
    mosquitto_destroy(mosq);
    mosquitto_lib_cleanup();
    return 1;
}
