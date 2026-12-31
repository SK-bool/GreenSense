# GreenSense
 
A smart greenhouse that measures soil moisture, temperature and light, and uses those readings to control a pump, fan and grow light on its own. Comes with a Laravel dashboard and a React Native app that alerts you when the soil gets too dry.
 
![Dashboard](docs/dashboard.png)
 
| Greenhouse | Test setup | App | Charts in the app |
|---|---|---|---|
| ![Greenhouse](docs/broeikas.jpg) | ![Test setup](docs/testopstelling.jpg) | ![App](docs/app.png) | ![Charts](docs/app-grafieken.png) |
 
## How it works
 
```mermaid
flowchart LR
    Pico["Pico 2 W<br>sensors and relays"] <-->|MQTT| Broker["Mosquitto"]
    Broker <-->|MQTT| Controller["Controller in C<br>thresholds"]
    Controller --> DB[("MariaDB")]
    DB --> Dashboard["Laravel dashboard"]
    Dashboard -->|JSON API| App["React Native app"]
```
 
| Folder | Contents | Technology |
|---|---|---|
| [`firmware`](firmware) | Sensors and relays on the Pico | C, Pico SDK, lwIP |
| [`controller`](controller) | Control logic and storage on the Raspberry Pi | C, Mosquitto, MariaDB |
| [`raspberry-pi`](raspberry-pi) | Wi-Fi access point and MQTT broker for the Pico | Bash, NetworkManager, Mosquitto |
| [`dashboard`](dashboard) | Live values, charts and history | PHP, Laravel, Chart.js |
| [`app`](app) | Readings, charts and dry-soil alerts | TypeScript, React Native, Expo |
 
## Quick preview
 
No hardware needed, runs on simulated readings (requires PHP 8.3+ and Composer):
 
```bash
cd dashboard
composer run setup
php artisan serve
```
 
## Control logic
 
| Reading | Topic | Action | Topic |
|---|---|---|---|
| Soil moisture < 30% | `pico/moisture` | Pump on until 35% | `pico/pump` |
| Temperature > 25 °C | `pico/temp` or `pico/temperature` | Fan on until 24 °C | `pico/fan` |
| Light < 300 lux | `pico/light` | Grow light on until 350 lux | `pico/lamp` |
 
The Pico switches off the pump, fan and light by itself if the connection drops or if no command arrives for 15 seconds. The pump also stops after 60 seconds of continuous pumping and then waits 5 minutes.
 
## Wiring
 
All sensors and relays are connected to a single Pico 2 W.
 
| Component | Pico pin |
|---|---|
| Soil moisture sensor (analog output) | GPIO 26 |
| LDR | Between 3V3 and GPIO 27, with 10 kΩ between GPIO 27 and GND |
| DHT11 (data) | GPIO 16 |
| Pump relay | GPIO 22 |
| Fan relay | GPIO 21 |
| Grow light relay | GPIO 20 |
 
Power the pump, fan and light separately, not through the Pico. Connect the GND of the relay modules to the GND of the Pico. The code expects relays that switch on with a high signal. To use different pins, change them at the top of `firmware/channels.c`.
 
The light level in lux is an estimate. Adjust `LDR_OHM_AT_10_LUX` in `firmware/convert.c` to match your LDR. Do not let the grow light shine on the LDR, otherwise it will keep switching itself off.
 
## Building and flashing the firmware
 
**Windows** (requires Git and Python 3; the script downloads everything else, about 2 GB):
 
```powershell
cd firmware
powershell -ExecutionPolicy Bypass -File build.ps1 -WifiSsid network -WifiPassword password
```
 
The result is `firmware/build/uf2/greensense_pico2_w.uf2`. If you have an older Pico W, add `-Board pico_w`.
 
**Linux or Raspberry Pi** (CMake downloads the Pico SDK automatically):
 
```bash
sudo apt install git cmake build-essential python3 gcc-arm-none-eabi libnewlib-arm-none-eabi libstdc++-arm-none-eabi-newlib
cd firmware
cmake -B build -DWIFI_SSID=network -DWIFI_PASSWORD=password
cmake --build build
```
 
**macOS** (use the Arm toolchain from the cask; the Homebrew formula `arm-none-eabi-gcc` lacks the C library):
 
```bash
brew install cmake
brew install --cask gcc-arm-embedded
cd firmware
cmake -B build -DWIFI_SSID=network -DWIFI_PASSWORD=password
cmake --build build
```
 
On Linux and macOS, the result is `firmware/build/greensense_pico2_w.uf2`.
 
Hold down BOOTSEL while plugging in the Pico, then copy the `.uf2` file to the drive that appears.
 
Leave out the password for an open network. To use a broker other than `192.168.4.1`, set `-MqttBroker` (Windows) or `-DMQTT_BROKER=` (CMake). The Wi-Fi password is stored in readable form in the `.uf2` file, so do not share that file.
 
## Installing on the Raspberry Pi
 
1. Turn the Pi into the access point for the Pico, using the same network name and password as in the firmware. The Pi gets the address `192.168.4.1`:
   ```bash
   raspberry-pi/access-point.sh setup network password
   ```
   The script sets the network to 2.4 GHz and WPA2-AES only. If WPA1/TKIP is also enabled, the Pico cannot connect (`Wifi mislukt: -2`, meaning "Wi-Fi failed").
2. Install Mosquitto and make it listen on the access point as well:
   ```bash
   sudo apt install mosquitto
   sudo cp raspberry-pi/mosquitto/greensense.conf /etc/mosquitto/conf.d/
   sudo install -D -m 644 raspberry-pi/mosquitto/service-override.conf /etc/systemd/system/mosquitto.service.d/greensense.conf
   sudo systemctl daemon-reload && sudo systemctl restart mosquitto
   ```
   Anyone on the access point can send messages without a password (`allow_anonymous true`), so keep the Wi-Fi password secret.
3. Create the database and a user in MariaDB. Choose your own password:
   ```bash
   sudo apt install mariadb-server
   sudo mariadb -e "CREATE DATABASE GreenSense; CREATE USER greensense@localhost IDENTIFIED BY 'password'; GRANT ALL ON GreenSense.* TO greensense@localhost;"
   ```
4. Put the [dashboard](dashboard) on the Pi, with `GREENSENSE_DEMO=false` and the database credentials in `.env`. `php artisan migrate` creates the tables. Start it with `php artisan serve --host=0.0.0.0`.
5. Build and install the controller:
   ```bash
   cd controller
   make deps            # installs the compiler and libraries
   make
   sudo make install    # installs the program and the service
   sudo nano /etc/greensense.env    # enter the database password
   sudo systemctl enable --now greensense-controller
   ```
   View the log with `journalctl -fu greensense-controller`.
 
## Tests
 
```bash
cd dashboard && php artisan test
cd app && npm test
cd controller && make test
cd firmware/tests && cc -I.. test_firmware.c ../actuator.c ../convert.c -o test -lm && ./test
```
 
