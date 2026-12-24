/*
 * Beveiliging van pomp, ventilator en lamp, los van de hardware zodat dit op een pc te testen is.
 *
 * De controller herhaalt "ON" zolang de actuator nodig is. Blijft dat uit
 * (controller gestopt, wifi weg), dan gaat hij vanzelf uit.
 */
#ifndef ACTUATOR_H
#define ACTUATOR_H

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#define ACTUATOR_COMMAND_TIMEOUT_MS 15000u  // Uit als er zo lang geen "ON" is gekomen

typedef enum { COMMAND_INVALID, COMMAND_ON, COMMAND_OFF } command_t;

typedef struct {
    uint32_t max_run_ms;   // Nooit langer dan dit achter elkaar aan (0 = geen maximum)
    uint32_t cooldown_ms;  // Rust na het bereiken van het maximum
} actuator_limits_t;

typedef struct {
    actuator_limits_t limits;
    bool on;
    bool cooling_down;
    uint32_t started_ms;
    uint32_t last_command_ms;
    uint32_t cooldown_started_ms;
} actuator_t;

command_t command_parse(const uint8_t *data, size_t len);
void actuator_command(actuator_t *actuator, command_t command, uint32_t now_ms);
void actuator_stop(actuator_t *actuator);
bool actuator_tick(actuator_t *actuator, uint32_t now_ms);  // Geeft terug of hij aan mag staan

#endif
