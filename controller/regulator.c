#include "regulator.h"

#include <math.h>
#include <stdlib.h>
#include <string.h>

bool regulator_update(regulator_t *r, double value) {
    // Reken alsof de actuator altijd aan gaat als de waarde te laag is.
    const double sign = r->on_when_below ? 1.0 : -1.0;
    const double distance = sign * (value - r->threshold);

    if (distance < 0) {
        r->on = true;
    } else if (distance >= r->hysteresis) {
        r->on = false;
    }
    return r->on;
}

// Een MQTT-payload is niet met een nul afgesloten en kan leeg zijn, dus eerst kopieren.
bool parse_measurement(const void *payload, size_t len, double *value) {
    char text[32];
    if (payload == NULL || len == 0 || len >= sizeof(text)) return false;
    memcpy(text, payload, len);
    text[len] = '\0';

    char *end;
    const double parsed = strtod(text, &end);
    if (end == text || *end != '\0' || !isfinite(parsed)) return false;
    *value = parsed;
    return true;
}
