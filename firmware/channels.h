/*
 * Een kanaal is een sensor met de actuator die daarbij hoort.
 * Alle kanalen zitten op dezelfde Pico; de aansluitingen staan in channels.c.
 */
#ifndef CHANNELS_H
#define CHANNELS_H

#include <stdbool.h>

#include "actuator.h"

#define CHANNEL_COUNT 3

typedef struct {
    const char *sensor_topic;
    const char *actuator_topic;
    unsigned int relay_pin;
    bool (*read)(float *value);  // false = mislukte meting, die wordt niet verzonden
    actuator_t actuator;
} channel_t;

extern channel_t channels[CHANNEL_COUNT];

void sensors_init(void);

#endif
