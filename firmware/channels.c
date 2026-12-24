#include "channels.h"

#include "convert.h"
#include "hardware/adc.h"
#include "hardware/sync.h"
#include "pico/stdlib.h"

// Sensoren
#define MOISTURE_PIN 26  // Bodemvochtsensor, analoog (ADC 0)
#define LIGHT_PIN 27     // LDR tussen 3V3 en deze pin, 10 kOhm naar GND (ADC 1)
#define DHT_PIN 16       // Data van de DHT11

// Relais
#define PUMP_PIN 22
#define FAN_PIN 21
#define LAMP_PIN 20

#define ADC_SAMPLES 16

#define DHT_START_MS 20     // Zo lang trekt de Pico de lijn laag om een meting te vragen
#define DHT_TIMEOUT_US 120  // Geen enkele puls van de sensor duurt langer
#define DHT_ONE_US 50       // Hoge puls: ongeveer 27 us is een 0, ongeveer 70 us is een 1

void sensors_init(void) {
    adc_init();
    adc_gpio_init(MOISTURE_PIN);
    adc_gpio_init(LIGHT_PIN);
    gpio_init(DHT_PIN);
    gpio_pull_up(DHT_PIN);
}

static uint16_t read_adc(unsigned int pin) {
    adc_select_input(pin - 26);  // GPIO 26 is ADC 0
    adc_read();                  // Na het wisselen telt de eerste meting niet mee
    uint32_t sum = 0;
    for (int i = 0; i < ADC_SAMPLES; i++) sum += adc_read();
    return (uint16_t)(sum / ADC_SAMPLES);
}

static bool read_moisture(float *value) {
    *value = moisture_percent(read_adc(MOISTURE_PIN));
    return true;
}

static bool read_light(float *value) {
    *value = light_lux(read_adc(LIGHT_PIN));
    return true;
}

static bool dht_wait_for(bool level) {
    const uint32_t start = time_us_32();
    while (gpio_get(DHT_PIN) != level) {
        if (time_us_32() - start > DHT_TIMEOUT_US) return false;
    }
    return true;
}

static bool dht_receive(uint8_t bytes[5]) {
    // Lijn komt omhoog, daarna antwoordt de sensor met laag, hoog en dan de eerste bit.
    if (!dht_wait_for(1) || !dht_wait_for(0) || !dht_wait_for(1) || !dht_wait_for(0)) return false;

    for (int i = 0; i < 40; i++) {
        if (!dht_wait_for(1)) return false;
        const uint32_t start = time_us_32();
        if (!dht_wait_for(0)) return false;
        bytes[i / 8] = (uint8_t)(bytes[i / 8] << 1 | (time_us_32() - start > DHT_ONE_US));
    }
    return true;
}

static bool read_temperature(float *value) {
    uint8_t bytes[5] = {0};

    gpio_put(DHT_PIN, 0);
    gpio_set_dir(DHT_PIN, GPIO_OUT);
    sleep_ms(DHT_START_MS);

    // Een wifi-interrupt zou de pulsmeting verstoren. Dit duurt ongeveer 5 ms.
    const uint32_t interrupts = save_and_disable_interrupts();
    gpio_set_dir(DHT_PIN, GPIO_IN);
    const bool received = dht_receive(bytes);
    restore_interrupts(interrupts);

    return received && dht11_temperature(bytes, value);
}

channel_t channels[CHANNEL_COUNT] = {
    {
        .sensor_topic = "pico/moisture",
        .actuator_topic = "pico/pump",
        .relay_pin = PUMP_PIN,
        .read = read_moisture,
        // Maximaal een minuut pompen, daarna 5 minuten laten intrekken.
        .actuator.limits = {.max_run_ms = 60000, .cooldown_ms = 300000},
    },
    {
        .sensor_topic = "pico/temp",
        .actuator_topic = "pico/fan",
        .relay_pin = FAN_PIN,
        .read = read_temperature,
    },
    {
        .sensor_topic = "pico/light",
        .actuator_topic = "pico/lamp",
        .relay_pin = LAMP_PIN,
        .read = read_light,
    },
};
