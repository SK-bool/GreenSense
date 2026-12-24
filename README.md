# GreenSense

Een slimme broeikas die bodemvocht, temperatuur en licht meet en daarop zelf een pomp, ventilator en groeilamp aanstuurt. Met een Laravel-dashboard en een React Native-app die waarschuwt bij te weinig water.

![Dashboard](docs/dashboard.png)

| Broeikas | Testopstelling | App | Grafieken in de app |
|---|---|---|---|
| ![Broeikas](docs/broeikas.jpg) | ![Testopstelling](docs/testopstelling.jpg) | ![App](docs/app.png) | ![Grafieken](docs/app-grafieken.png) |

## Hoe het werkt

```mermaid
flowchart LR
    Pico["Pico 2 W<br>sensoren en relais"] <-->|MQTT| Broker["Mosquitto"]
    Broker <-->|MQTT| Controller["Controller in C<br>drempelwaarden"]
    Controller --> DB[("MariaDB")]
    DB --> Dashboard["Laravel-dashboard"]
    Dashboard -->|JSON-API| App["React Native-app"]
```

| Map | Inhoud | Techniek |
|---|---|---|
| [`firmware`](firmware) | Sensoren en relais op de Pico | C, Pico SDK, lwIP |
| [`controller`](controller) | Regeling en opslag op de Raspberry Pi | C, Mosquitto, MariaDB |
| [`dashboard`](dashboard) | Live waarden, grafieken en historie | PHP, Laravel, Chart.js |
| [`app`](app) | Metingen, grafieken en melding bij droogte | TypeScript, React Native, Expo |

## Snel bekijken

Zonder hardware, met gesimuleerde metingen (PHP 8.3+ en Composer nodig):

```bash
cd dashboard
composer run setup
php artisan serve
```

## Regeling

| Meting | Topic | Actie | Topic |
|---|---|---|---|
| Bodemvocht < 30% | `pico/moisture` | Pomp aan tot 35% | `pico/pump` |
| Temperatuur > 25 °C | `pico/temp` of `pico/temperature` | Ventilator aan tot 24 °C | `pico/fan` |
| Licht < 300 lux | `pico/light` | Groeilamp aan tot 350 lux | `pico/lamp` |

De Pico schakelt pomp, ventilator en lamp zelf uit als de verbinding wegvalt of als er 15 seconden geen commando komt. De pomp stopt ook na 60 seconden achter elkaar pompen en wacht dan 5 minuten.

## Aansluitingen

Alle sensoren en relais zitten op één Pico 2 W.

| Onderdeel | Pico-pin |
|---|---|
| Bodemvochtsensor (analoge uitgang) | GPIO 26 |
| LDR | Tussen 3V3 en GPIO 27, met 10 kΩ tussen GPIO 27 en GND |
| DHT11 (data) | GPIO 16 |
| Relais pomp | GPIO 22 |
| Relais ventilator | GPIO 21 |
| Relais groeilamp | GPIO 20 |

Voed pomp, ventilator en lamp apart en niet via de Pico. Verbind de GND van de relaismodules met die van de Pico. De code verwacht relais die aangaan bij een hoog signaal. Andere pinnen kies je bovenin `firmware/channels.c`.

De lichtsterkte in lux is een schatting. Pas `LDR_OHM_AT_10_LUX` in `firmware/convert.c` aan voor jouw LDR. De groeilamp mag niet op de LDR schijnen, anders schakelt hij zichzelf steeds uit.

## Firmware bouwen en flashen

**Windows** (Git en Python 3 nodig; de rest haalt het script zelf op, ongeveer 2 GB):

```powershell
cd firmware
powershell -ExecutionPolicy Bypass -File build.ps1 -WifiSsid netwerk -WifiPassword wachtwoord
```

Het resultaat is `firmware/build/uf2/greensense_pico2_w.uf2`. Heb je een oudere Pico W, voeg dan `-Board pico_w` toe.

**Linux of Raspberry Pi** (CMake haalt de Pico SDK zelf op):

```bash
sudo apt install git cmake build-essential python3 gcc-arm-none-eabi libnewlib-arm-none-eabi libstdc++-arm-none-eabi-newlib
cd firmware
cmake -B build -DWIFI_SSID=netwerk -DWIFI_PASSWORD=wachtwoord
cmake --build build
```

Houd BOOTSEL ingedrukt terwijl je de Pico aansluit en kopieer het `.uf2`-bestand naar de schijf die verschijnt.

Laat het wachtwoord weg bij een open netwerk. Een andere broker dan `192.168.4.1` kies je met `-MqttBroker` (Windows) of `-DMQTT_BROKER=` (CMake). Het wifi-wachtwoord staat leesbaar in het `.uf2`-bestand, dus deel dat bestand niet.

## Installeren op de Raspberry Pi

1. Maak in MariaDB de database en een gebruiker. Kies een eigen wachtwoord:
   ```bash
   sudo apt install mosquitto mariadb-server
   sudo mariadb -e "CREATE DATABASE GreenSense; CREATE USER greensense@localhost IDENTIFIED BY 'wachtwoord'; GRANT ALL ON GreenSense.* TO greensense@localhost;"
   ```
2. Zet het [dashboard](dashboard) op de Pi, met `GREENSENSE_DEMO=false` en de databasegegevens in `.env`. `php artisan migrate` maakt de tabellen. Start het met `php artisan serve --host=0.0.0.0`.
3. Bouw en installeer de controller:
   ```bash
   cd controller
   make deps            # installeert compiler en libraries
   make
   sudo make install    # installeert het programma en de service
   sudo nano /etc/greensense.env    # vul het databasewachtwoord in
   sudo systemctl enable --now greensense-controller
   ```
   De log bekijk je met `journalctl -fu greensense-controller`.

Mosquitto accepteert standaard alleen lokale verbindingen. Voeg voor de Pico een `listener 1883 192.168.4.1` toe en regel de toegang met `allow_anonymous true` op een afgeschermd netwerk.

## Tests

```bash
cd dashboard && php artisan test
cd app && npm test
cd controller && make test
cd firmware/tests && cc -I.. test_firmware.c ../actuator.c ../convert.c -o test -lm && ./test
```
