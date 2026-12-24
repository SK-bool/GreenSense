// Draait op je pc: cc -I.. test_firmware.c ../actuator.c ../convert.c -o test -lm && ./test
#undef NDEBUG
#include <assert.h>
#include <math.h>
#include <stdio.h>

#include "actuator.h"
#include "convert.h"

static command_t parse(const char *text, size_t len) {
    return command_parse((const uint8_t *)text, len);
}

static void test_commands(void) {
    assert(parse("ON", 2) == COMMAND_ON);
    assert(parse("OFF", 3) == COMMAND_OFF);
    assert(parse("ON", 0) == COMMAND_INVALID);
    assert(parse("ON", 1) == COMMAND_INVALID);
    assert(parse("ONX", 3) == COMMAND_INVALID);
}

static void test_pump(void) {
    const actuator_t fresh = {.limits = {.max_run_ms = 60000, .cooldown_ms = 300000}};
    actuator_t pump = fresh;
    actuator_command(&pump, COMMAND_ON, 1000);
    assert(actuator_tick(&pump, 1000 + ACTUATOR_COMMAND_TIMEOUT_MS - 1));
    assert(!actuator_tick(&pump, 1000 + ACTUATOR_COMMAND_TIMEOUT_MS));

    // Herhaalde ON-commando's houden de pomp aan, maar niet langer dan de maximale tijd.
    pump = fresh;
    uint32_t t = 0;
    for (; t < 60000; t += 5000) {
        actuator_command(&pump, COMMAND_ON, t);
        assert(pump.on);
    }
    actuator_command(&pump, COMMAND_ON, t);
    assert(!pump.on && pump.cooling_down);
    actuator_command(&pump, COMMAND_ON, t + 299999);
    assert(!pump.on);
    actuator_command(&pump, COMMAND_ON, t + 300000);
    assert(pump.on);
    actuator_command(&pump, COMMAND_OFF, t + 300001);
    assert(!pump.on);

    // Overloop van de milliseconde-teller (na 49 dagen).
    pump = fresh;
    actuator_command(&pump, COMMAND_ON, UINT32_MAX - 100);
    assert(actuator_tick(&pump, 1000));
    assert(!actuator_tick(&pump, ACTUATOR_COMMAND_TIMEOUT_MS));
}

// Ventilator en lamp mogen uren aan blijven, maar gaan wel uit zonder commando's.
static void test_without_maximum(void) {
    actuator_t lamp = {0};
    uint32_t t = 0;
    for (; t < 8 * 3600000u; t += 5000) {
        actuator_command(&lamp, COMMAND_ON, t);
        assert(lamp.on);
    }
    assert(!actuator_tick(&lamp, t + ACTUATOR_COMMAND_TIMEOUT_MS));
}

static void test_conversions(void) {
    assert(moisture_percent(0) == 100.0f && moisture_percent(ADC_MAX) == 0.0f);

    assert(light_lux(0) == 0.0f && light_lux(ADC_MAX) == 100000.0f);
    assert(fabsf(light_lux(1638) - 10.0f) < 0.1f);  // 15 kOhm in de deler hoort bij 10 lux
    for (uint16_t raw = 1; raw <= ADC_MAX; raw++) assert(light_lux(raw) >= light_lux(raw - 1));

    float celsius = 0;
    assert(dht11_temperature((uint8_t[]){45, 0, 23, 4, 72}, &celsius) && fabsf(celsius - 23.4f) < 0.01f);
    assert(dht11_temperature((uint8_t[]){45, 0, 2, 0x85, 180}, &celsius) && fabsf(celsius + 2.5f) < 0.01f);
    assert(!dht11_temperature((uint8_t[]){45, 0, 23, 4, 73}, &celsius));
    assert(!dht11_temperature((uint8_t[]){0, 0, 0, 0, 0}, &celsius));
}

int main(void) {
    test_commands();
    test_pump();
    test_without_maximum();
    test_conversions();
    puts("firmware: alle tests geslaagd");
    return 0;
}
