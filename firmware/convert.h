// Omrekenen van ruwe sensorwaarden, los van de hardware zodat dit op een pc te testen is.
#ifndef CONVERT_H
#define CONVERT_H

#include <stdbool.h>
#include <stdint.h>

#define ADC_MAX 4095

float moisture_percent(uint16_t raw);
float light_lux(uint16_t raw);
bool dht11_temperature(const uint8_t bytes[5], float *celsius);

#endif
