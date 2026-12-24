<?php

return [
    // Demomodus: gesimuleerde metingen, zodat het dashboard zonder broeikas te bekijken is.
    'demo' => (bool) env('GREENSENSE_DEMO', false),

    // Na zoveel seconden zonder meting geldt een sensor als offline.
    'offline_after' => 120,

    // Zelfde drempels als de controller op de Raspberry Pi (zie controller/.env.example).
    'sensors' => [
        0 => [
            'key' => 'temperature',
            'name' => 'Temperatuur',
            'unit' => '°C',
            'threshold' => (float) env('TEMP_THRESHOLD', 25),
            'alert_when' => 'above',
            'alert' => 'Te warm, ventilator nodig',
        ],
        1 => [
            'key' => 'moisture',
            'name' => 'Bodemvocht',
            'unit' => '%',
            'threshold' => (float) env('MOISTURE_THRESHOLD', 30),
            'alert_when' => 'below',
            'alert' => 'Te droog, water nodig',
        ],
        2 => [
            'key' => 'light',
            'name' => 'Licht',
            'unit' => 'lux',
            'threshold' => (float) env('LIGHT_THRESHOLD', 300),
            'alert_when' => 'below',
            'alert' => 'Te donker, groeilamp nodig',
        ],
    ],

    'admin' => [
        'email' => env('ADMIN_EMAIL'),
        'password' => env('ADMIN_PASSWORD'),
    ],
];
