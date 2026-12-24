cmake_minimum_required(VERSION 3.13)

# Bordkeuze: pico2_w (RP2350, standaard) of pico_w (RP2040).
# Moet bekend zijn voordat de SDK wordt geladen, want die kiest hiermee chip en compiler.
set(PICO_BOARD pico2_w CACHE STRING "pico2_w of pico_w")
if(NOT PICO_BOARD MATCHES "^(pico_w|pico2_w)$")
    message(FATAL_ERROR "PICO_BOARD is '${PICO_BOARD}', maar moet pico_w of pico2_w zijn (wifi is nodig)")
endif()

# Geen eigen SDK opgegeven? Dan haalt CMake hem zelf op.
if(NOT PICO_SDK_PATH AND NOT DEFINED ENV{PICO_SDK_PATH})
    set(PICO_SDK_FETCH_FROM_GIT ON)
    set(PICO_SDK_FETCH_FROM_GIT_TAG 2.2.0)
endif()
include(pico_sdk_import.cmake)
project(greensense_firmware C CXX ASM)
set(CMAKE_C_STANDARD 11)
set(CMAKE_CXX_STANDARD 17)

set(WIFI_SSID "" CACHE STRING "Naam van het wifi-netwerk")
set(WIFI_PASSWORD "" CACHE STRING "Wifi-wachtwoord (leeg = open netwerk)")
set(MQTT_BROKER "192.168.4.1" CACHE STRING "IP-adres van de MQTT-broker")
if(WIFI_SSID STREQUAL "")
    message(FATAL_ERROR "Geef je wifi-netwerk op met -DWIFI_SSID=naam")
endif()

pico_sdk_init()

add_executable(greensense main.c actuator.c convert.c channels.c)
set_target_properties(greensense PROPERTIES OUTPUT_NAME greensense_${PICO_BOARD})
target_compile_definitions(greensense PRIVATE
    WIFI_SSID="${WIFI_SSID}"
    WIFI_PASSWORD="${WIFI_PASSWORD}"
    MQTT_BROKER="${MQTT_BROKER}"
)
target_include_directories(greensense PRIVATE ${CMAKE_CURRENT_LIST_DIR})
target_link_libraries(greensense
    pico_stdlib
    pico_cyw43_arch_lwip_threadsafe_background
    pico_lwip_mqtt
    hardware_adc
)
pico_enable_stdio_usb(greensense 1)
pico_enable_stdio_uart(greensense 1)
pico_add_extra_outputs(greensense)
