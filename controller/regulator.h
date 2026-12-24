// Drempelwaardelogica, los van MQTT en database zodat die apart te testen is.
#ifndef REGULATOR_H
#define REGULATOR_H

#include <stdbool.h>
#include <stddef.h>

typedef struct {
    double threshold;
    double hysteresis;   // Marge waarna pas wordt uitgeschakeld, tegen snel schakelen
    bool on_when_below;  // true: aan onder de drempel (pomp, lamp), false: aan erboven (ventilator)
    bool on;
} regulator_t;

bool regulator_update(regulator_t *regulator, double value);
bool parse_measurement(const void *payload, size_t len, double *value);

#endif
