#!/usr/bin/env bash
# Maakt van de Raspberry Pi het wifi-access point waar de Pico op inlogt (NetworkManager,
# Raspberry Pi OS Bookworm of nieuwer). De Pi krijgt 192.168.4.1 en deelt via DHCP adressen uit.
#
#   ./access-point.sh setup netwerk wachtwoord   # eenmalig, start daarna vanzelf bij het opstarten
#   ./access-point.sh up | down | status
set -euo pipefail

CON_NAME=GreenSense-AP
IFACE=wlan0
ADDRESS=192.168.4.1/24

setup() {
    local ssid=$1 password=$2
    if (( ${#password} < 8 )); then
        echo "Het wachtwoord moet minstens 8 tekens hebben (eis van WPA2)" >&2
        exit 1
    fi
    if ! nmcli -t -f NAME con show | grep -qx "$CON_NAME"; then
        sudo nmcli con add type wifi ifname "$IFACE" con-name "$CON_NAME" ssid "$ssid"
    fi
    # De Pico 2 W heeft alleen 2,4 GHz (band bg) en verbindt alleen met WPA2-AES. Biedt het
    # access point ook WPA1/TKIP aan, dan krijgt de Pico een time-out (Wifi mislukt: -2).
    sudo nmcli con modify "$CON_NAME" \
        connection.autoconnect yes \
        connection.autoconnect-priority 100 \
        802-11-wireless.ssid "$ssid" \
        802-11-wireless.mode ap \
        802-11-wireless.band bg \
        ipv4.method shared \
        ipv4.addresses "$ADDRESS" \
        wifi-sec.key-mgmt wpa-psk \
        wifi-sec.psk "$password" \
        wifi-sec.proto rsn \
        wifi-sec.pairwise ccmp \
        wifi-sec.group ccmp \
        wifi-sec.pmf disable
    up
}

up() {
    sudo nmcli con up "$CON_NAME"
    status
}

status() {
    local state ssid ip
    state=$(nmcli -g GENERAL.STATE con show "$CON_NAME" 2>/dev/null || true)
    ssid=$(nmcli -g 802-11-wireless.ssid con show "$CON_NAME" 2>/dev/null || true)
    ip=$(ip -4 -o addr show "$IFACE" 2>/dev/null | awk '{print $4}' || true)
    echo "Verbinding : $CON_NAME (${state:-niet actief})"
    echo "Netwerk    : ${ssid:-niet ingesteld}"
    echo "Adres Pi   : ${ip:-geen}"
}

command -v nmcli >/dev/null || { echo "nmcli niet gevonden: dit script heeft NetworkManager nodig" >&2; exit 1; }

case "${1:-}" in
    setup)
        [[ $# -eq 3 ]] || { echo "Gebruik: $0 setup netwerk wachtwoord" >&2; exit 1; }
        setup "$2" "$3" ;;
    up)     up ;;
    down)   sudo nmcli con down "$CON_NAME" ;;
    status) status ;;
    *)
        echo "Gebruik: $0 setup netwerk wachtwoord | up | down | status" >&2
        exit 1 ;;
esac
