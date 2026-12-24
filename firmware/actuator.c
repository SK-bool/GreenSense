#include "actuator.h"

#include <string.h>

// Alleen exact "ON" of "OFF" telt. Een leeg of afgekapt bericht mag nooit iets aanzetten.
command_t command_parse(const uint8_t *data, size_t len) {
    if (len == 2 && memcmp(data, "ON", 2) == 0) return COMMAND_ON;
    if (len == 3 && memcmp(data, "OFF", 3) == 0) return COMMAND_OFF;
    return COMMAND_INVALID;
}

void actuator_stop(actuator_t *a) {
    a->on = false;
}

void actuator_command(actuator_t *a, command_t command, uint32_t now_ms) {
    actuator_tick(a, now_ms);

    if (command == COMMAND_OFF) {
        actuator_stop(a);
    } else if (command == COMMAND_ON && !a->cooling_down) {
        if (!a->on) {
            a->on = true;
            a->started_ms = now_ms;
        }
        a->last_command_ms = now_ms;
    }
}

// Verschillen met uint32_t blijven kloppen als de milliseconde-teller overloopt.
bool actuator_tick(actuator_t *a, uint32_t now_ms) {
    if (a->cooling_down && now_ms - a->cooldown_started_ms >= a->limits.cooldown_ms) {
        a->cooling_down = false;
    }
    if (a->on && a->limits.max_run_ms > 0 && now_ms - a->started_ms >= a->limits.max_run_ms) {
        actuator_stop(a);
        a->cooling_down = true;
        a->cooldown_started_ms = now_ms;
    }
    if (a->on && now_ms - a->last_command_ms >= ACTUATOR_COMMAND_TIMEOUT_MS) {
        actuator_stop(a);
    }
    return a->on;
}
