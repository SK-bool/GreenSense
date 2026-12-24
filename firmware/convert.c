#include "convert.h"

#include <math.h>

// Eigenschappen van een veelgebruikte LDR (GL5528). De uitkomst is een schatting:
// vergelijk met een luxmeter en pas LDR_OHM_AT_10_LUX aan voor jouw exemplaar.
#define DIVIDER_OHM 10000.0f
#define LDR_OHM_AT_10_LUX 15000.0f
#define LDR_GAMMA 0.7f
#define LUX_MAX 100000.0f

// Droge grond geeft een hoge ADC-waarde, dus omkeren naar een percentage.
float moisture_percent(uint16_t raw) {
    return (1.0f - (float)raw / ADC_MAX) * 100.0f;
}

// De LDR zit tussen 3V3 en de ADC-pin, de vaste weerstand tussen de pin en GND.
// Meer licht betekent dus een hogere ADC-waarde.
float light_lux(uint16_t raw) {
    if (raw == 0) return 0.0f;
    if (raw >= ADC_MAX) return LUX_MAX;
    const float ldr_ohm = DIVIDER_OHM * (float)(ADC_MAX - raw) / raw;
    return fminf(10.0f * powf(LDR_OHM_AT_10_LUX / ldr_ohm, 1.0f / LDR_GAMMA), LUX_MAX);
}

// Bytes van de DHT11: vocht, vocht (decimaal), temperatuur, temperatuur (decimaal), controlesom.
bool dht11_temperature(const uint8_t b[5], float *celsius) {
    if ((uint8_t)(b[0] + b[1] + b[2] + b[3]) != b[4]) return false;
    if (b[0] == 0 && b[2] == 0) return false;  // Alleen nullen: lijn zit vast op laag

    const float value = b[2] + (b[3] & 0x7F) / 10.0f;
    *celsius = (b[3] & 0x80) ? -value : value;
    return true;
}
