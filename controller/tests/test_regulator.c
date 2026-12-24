#undef NDEBUG
#include <assert.h>
#include <stdio.h>

#include "regulator.h"

int main(void) {
    regulator_t pump = {.threshold = 30, .hysteresis = 5, .on_when_below = true};
    assert(!regulator_update(&pump, 30));
    assert(regulator_update(&pump, 29.9));
    assert(regulator_update(&pump, 34.9));  // Binnen de marge: blijft aan
    assert(!regulator_update(&pump, 35));
    assert(!regulator_update(&pump, 31));   // Binnen de marge: blijft uit

    regulator_t fan = {.threshold = 25, .hysteresis = 1, .on_when_below = false};
    assert(!regulator_update(&fan, 25));
    assert(regulator_update(&fan, 25.1));
    assert(regulator_update(&fan, 24.5));
    assert(!regulator_update(&fan, 24));

    double value;
    assert(parse_measurement("23.50", 5, &value) && value == 23.5);
    assert(parse_measurement("23.50", 2, &value) && value == 23);
    assert(!parse_measurement(NULL, 0, &value));
    assert(!parse_measurement("abc", 3, &value));
    assert(!parse_measurement("12abc", 5, &value));
    assert(!parse_measurement("nan", 3, &value));

    puts("regulator: alle tests geslaagd");
    return 0;
}
