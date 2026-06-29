#!/usr/bin/env python3
"""
Polls the phone data server and syncs all sensors to Home Assistant.

Usage:
  python ha_sync.py [config.yaml]   # defaults to config.yaml in cwd

Install dependencies (hive PC):
  pip install requests pyyaml
"""

import logging
import sys
import time
from pathlib import Path
from typing import Optional

import requests
import yaml

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s  %(levelname)-7s  %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
)
log = logging.getLogger("phone_ha_sync")


# ---------------------------------------------------------------------------
# Config
# ---------------------------------------------------------------------------

def load_config(path: str) -> dict:
    with open(path) as f:
        cfg = yaml.safe_load(f)
    for key in ("phone", "home_assistant"):
        if key not in cfg:
            raise KeyError(f"Missing required config section: {key}")
    if "ip"    not in cfg["phone"]:
        raise KeyError("Missing phone.ip in config")
    if "url"   not in cfg["home_assistant"]:
        raise KeyError("Missing home_assistant.url in config")
    if "token" not in cfg["home_assistant"]:
        raise KeyError("Missing home_assistant.token in config")
    return cfg


# ---------------------------------------------------------------------------
# Phone fetch
# ---------------------------------------------------------------------------

def fetch_phone_data(url: str, timeout: int) -> Optional[dict]:
    try:
        resp = requests.get(url, timeout=timeout)
        resp.raise_for_status()
        return resp.json()
    except requests.ConnectionError:
        log.warning("Cannot reach phone — is it on Tailscale and the server running?")
    except requests.Timeout:
        log.warning("Phone request timed out after %ds", timeout)
    except requests.RequestException as exc:
        log.warning("Phone fetch error: %s", exc)
    return None


# ---------------------------------------------------------------------------
# HA posting
# ---------------------------------------------------------------------------

def post_ha_state(ha_url: str, token: str, entity_id: str, state: str, attrs: dict) -> bool:
    headers = {
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json",
    }
    try:
        resp = requests.post(
            f"{ha_url}/api/states/{entity_id}",
            headers=headers,
            json={"state": state, "attributes": attrs},
            timeout=10,
        )
        resp.raise_for_status()
        return True
    except requests.RequestException as exc:
        log.warning("HA post failed for %s: %s", entity_id, exc)
        return False


# ---------------------------------------------------------------------------
# Sensor helpers
# ---------------------------------------------------------------------------

def _s(eid, state, attrs):
    """Return a (entity_id, str_state, attributes) triple."""
    return eid, str(state) if state is not None else "unknown", attrs


def _val(data: dict, *keys, default=None):
    """Safely traverse nested dict."""
    v = data
    for k in keys:
        if not isinstance(v, dict):
            return default
        v = v.get(k, default)
    return v


# ---------------------------------------------------------------------------
# Sensor mapping: phone JSON → HA entity triples
# ---------------------------------------------------------------------------

def build_states(data: dict, prefix: str) -> list[tuple[str, str, dict]]:
    p = prefix
    states: list[tuple[str, str, dict]] = []

    # ── Battery ──────────────────────────────────────────────────────────
    bat = data.get("battery", {})
    if bat.get("level") is not None:
        states.append(_s(f"sensor.{p}_battery_level", bat["level"],
            {"unit_of_measurement": "%", "device_class": "battery",
             "friendly_name": "Phone Battery Level"}))
    if bat.get("status"):
        states.append(_s(f"sensor.{p}_battery_status", bat["status"].lower(),
            {"friendly_name": "Phone Battery Status", "icon": "mdi:battery-charging"}))
    if bat.get("plugged"):
        states.append(_s(f"sensor.{p}_charging_source", bat["plugged"].lower(),
            {"friendly_name": "Phone Charging Source", "icon": "mdi:power-plug"}))
    if bat.get("temperature_c") is not None:
        states.append(_s(f"sensor.{p}_battery_temperature", round(bat["temperature_c"], 1),
            {"unit_of_measurement": "°C", "device_class": "temperature",
             "friendly_name": "Phone Battery Temperature"}))

    # ── Location ─────────────────────────────────────────────────────────
    loc = data.get("location", {})
    if loc.get("latitude") is not None and loc.get("longitude") is not None:
        lat = round(loc["latitude"], 6)
        lon = round(loc["longitude"], 6)
        acc = round(loc.get("accuracy_m") or 0, 1)
        # device_tracker shows up on the HA map
        states.append(_s(f"device_tracker.{p}", "not_home",
            {"latitude": lat, "longitude": lon, "gps_accuracy": acc,
             "friendly_name": "My Phone", "source_type": "gps"}))
        states.append(_s(f"sensor.{p}_latitude", lat,
            {"friendly_name": "Phone Latitude", "icon": "mdi:map-marker"}))
        states.append(_s(f"sensor.{p}_longitude", lon,
            {"friendly_name": "Phone Longitude", "icon": "mdi:map-marker"}))
        if loc.get("accuracy_m") is not None:
            states.append(_s(f"sensor.{p}_gps_accuracy", acc,
                {"unit_of_measurement": "m", "friendly_name": "Phone GPS Accuracy",
                 "icon": "mdi:crosshairs-gps"}))
        if loc.get("altitude_m") is not None:
            states.append(_s(f"sensor.{p}_altitude", round(loc["altitude_m"], 1),
                {"unit_of_measurement": "m", "friendly_name": "Phone Altitude"}))
        if loc.get("speed_ms") is not None:
            states.append(_s(f"sensor.{p}_speed", round(loc["speed_ms"], 2),
                {"unit_of_measurement": "m/s", "friendly_name": "Phone Speed",
                 "icon": "mdi:speedometer"}))

    # ── Notifications ─────────────────────────────────────────────────────
    notif = data.get("notifications", {})
    if "count" in notif:
        states.append(_s(f"sensor.{p}_notification_count", notif["count"],
            {"friendly_name": "Phone Notification Count", "icon": "mdi:bell",
             "apps": notif.get("apps", {})}))

    # ── Storage ───────────────────────────────────────────────────────────
    stor = data.get("storage", {})
    if stor.get("total_gb") is not None:
        states.append(_s(f"sensor.{p}_storage_used_gb", stor["used_gb"],
            {"unit_of_measurement": "GB", "friendly_name": "Phone Storage Used",
             "icon": "mdi:harddisk"}))
        states.append(_s(f"sensor.{p}_storage_free_gb", stor["free_gb"],
            {"unit_of_measurement": "GB", "friendly_name": "Phone Storage Free",
             "icon": "mdi:harddisk"}))
        states.append(_s(f"sensor.{p}_storage_total_gb", stor["total_gb"],
            {"unit_of_measurement": "GB", "friendly_name": "Phone Storage Total",
             "icon": "mdi:harddisk"}))
        states.append(_s(f"sensor.{p}_storage_used_pct", stor["used_percent"],
            {"unit_of_measurement": "%", "friendly_name": "Phone Storage Used %",
             "icon": "mdi:harddisk"}))

    # ── WiFi ──────────────────────────────────────────────────────────────
    wifi = data.get("wifi", {})
    states.append(_s(f"binary_sensor.{p}_wifi_connected",
        "on" if wifi.get("connected") else "off",
        {"friendly_name": "Phone WiFi Connected", "icon": "mdi:wifi"}))
    if wifi.get("ssid"):
        states.append(_s(f"sensor.{p}_wifi_ssid", wifi["ssid"],
            {"friendly_name": "Phone WiFi SSID", "icon": "mdi:wifi"}))
    if wifi.get("rssi") is not None:
        states.append(_s(f"sensor.{p}_wifi_rssi", wifi["rssi"],
            {"unit_of_measurement": "dBm", "friendly_name": "Phone WiFi Signal",
             "icon": "mdi:wifi-strength-2"}))
    if wifi.get("link_speed_mbps") is not None:
        states.append(_s(f"sensor.{p}_wifi_speed", wifi["link_speed_mbps"],
            {"unit_of_measurement": "Mbps", "friendly_name": "Phone WiFi Link Speed",
             "icon": "mdi:wifi-arrow-left-right"}))

    # ── Cell ─────────────────────────────────────────────────────────────
    cell = data.get("cell", {})
    if cell.get("signal_dbm") is not None:
        states.append(_s(f"sensor.{p}_cell_signal", cell["signal_dbm"],
            {"unit_of_measurement": "dBm", "friendly_name": "Phone Cell Signal",
             "icon": "mdi:signal", "network_type": cell.get("network_type"),
             "operator": cell.get("operator")}))
    if cell.get("network_type"):
        states.append(_s(f"sensor.{p}_network_type", cell["network_type"].upper(),
            {"friendly_name": "Phone Network Type", "icon": "mdi:signal-4g",
             "operator": cell.get("operator"), "roaming": cell.get("roaming")}))
    if cell.get("roaming") is not None:
        states.append(_s(f"binary_sensor.{p}_roaming",
            "on" if cell["roaming"] else "off",
            {"friendly_name": "Phone Roaming", "icon": "mdi:airplane"}))

    # ── Physical sensors ──────────────────────────────────────────────────
    sens = data.get("sensors", {})
    if sens.get("light_lux") is not None:
        states.append(_s(f"sensor.{p}_light", sens["light_lux"],
            {"unit_of_measurement": "lx", "device_class": "illuminance",
             "friendly_name": "Phone Ambient Light"}))
    if sens.get("proximity_cm") is not None:
        states.append(_s(f"sensor.{p}_proximity", sens["proximity_cm"],
            {"unit_of_measurement": "cm", "friendly_name": "Phone Proximity",
             "icon": "mdi:hand-wave"}))
    if sens.get("steps") is not None:
        states.append(_s(f"sensor.{p}_steps", int(sens["steps"]),
            {"friendly_name": "Phone Step Counter", "icon": "mdi:walk",
             "state_class": "total_increasing"}))
    if sens.get("pressure_hpa") is not None:
        states.append(_s(f"sensor.{p}_pressure", sens["pressure_hpa"],
            {"unit_of_measurement": "hPa", "device_class": "pressure",
             "friendly_name": "Phone Barometric Pressure"}))
    if sens.get("humidity_pct") is not None:
        states.append(_s(f"sensor.{p}_humidity", sens["humidity_pct"],
            {"unit_of_measurement": "%", "device_class": "humidity",
             "friendly_name": "Phone Humidity"}))

    # ── System resources ──────────────────────────────────────────────────
    sys_ = data.get("system", {})
    if sys_.get("ram_total_mb") is not None:
        states.append(_s(f"sensor.{p}_ram_used_pct", sys_["ram_used_pct"],
            {"unit_of_measurement": "%", "friendly_name": "Phone RAM Used %",
             "icon": "mdi:memory",
             "used_mb": sys_.get("ram_used_mb"),
             "available_mb": sys_.get("ram_available_mb"),
             "total_mb": sys_.get("ram_total_mb")}))
    if sys_.get("load_1min") is not None:
        states.append(_s(f"sensor.{p}_load_1min", sys_["load_1min"],
            {"friendly_name": "Phone CPU Load (1 min)", "icon": "mdi:cpu-64-bit",
             "load_5min": sys_.get("load_5min"),
             "load_15min": sys_.get("load_15min")}))
    if sys_.get("net_rx_bytes") is not None:
        states.append(_s(f"sensor.{p}_net_rx_bytes", sys_["net_rx_bytes"],
            {"unit_of_measurement": "B", "friendly_name": "Phone Network RX Total",
             "icon": "mdi:download-network",
             "state_class": "total_increasing",
             "interface": sys_.get("net_interface")}))
        states.append(_s(f"sensor.{p}_net_tx_bytes", sys_["net_tx_bytes"],
            {"unit_of_measurement": "B", "friendly_name": "Phone Network TX Total",
             "icon": "mdi:upload-network",
             "state_class": "total_increasing",
             "interface": sys_.get("net_interface")}))

    # ── Volume ────────────────────────────────────────────────────────────
    vol = data.get("volume", {})
    for stream in ("music", "ring", "alarm", "notification", "call"):
        info = vol.get(stream)
        if info and info.get("level") is not None:
            max_v = info.get("max") or 15
            states.append(_s(f"sensor.{p}_volume_{stream}", info["level"],
                {"unit_of_measurement": f"/{max_v}",
                 "friendly_name": f"Phone Volume ({stream.title()})",
                 "icon": "mdi:volume-high", "max": max_v}))

    # ── Media ─────────────────────────────────────────────────────────────
    media = data.get("media", {})
    if media.get("status"):
        states.append(_s(f"sensor.{p}_media_status", media["status"],
            {"friendly_name": "Phone Media Status", "icon": "mdi:music",
             "title": media.get("title"),
             "artist": media.get("artist"),
             "album": media.get("album")}))

    # ── Last call ─────────────────────────────────────────────────────────
    call = data.get("last_call", {})
    if call.get("type"):
        states.append(_s(f"sensor.{p}_last_call_type", call["type"].lower(),
            {"friendly_name": "Phone Last Call Type", "icon": "mdi:phone-log",
             "name": call.get("name"), "number": call.get("number"),
             "duration_s": call.get("duration_s"), "date": call.get("date")}))

    # ── Bluetooth ─────────────────────────────────────────────────────────
    bt = data.get("bluetooth", {})
    states.append(_s(f"binary_sensor.{p}_bluetooth",
        "on" if bt.get("enabled") else "off",
        {"friendly_name": "Phone Bluetooth", "icon": "mdi:bluetooth"}))
    if bt.get("enabled"):
        states.append(_s(f"sensor.{p}_bt_device_count", bt.get("connected_count", 0),
            {"friendly_name": "Phone BT Devices Connected", "icon": "mdi:bluetooth-connect",
             "devices": bt.get("connected_devices", [])}))

    return states


# ---------------------------------------------------------------------------
# Sync loop
# ---------------------------------------------------------------------------

def sync_once(cfg: dict) -> bool:
    phone_cfg = cfg["phone"]
    ha_cfg    = cfg["home_assistant"]
    prefix    = cfg.get("sync", {}).get("entity_prefix", "phone")

    url  = f"http://{phone_cfg['ip']}:{phone_cfg.get('port', 8765)}/data"
    data = fetch_phone_data(url, timeout=phone_cfg.get("timeout", 10))
    if data is None:
        return False

    ha_url = ha_cfg["url"].rstrip("/")
    token  = ha_cfg["token"]
    entity_list = build_states(data, prefix)

    ok = sum(
        post_ha_state(ha_url, token, eid, state, attrs)
        for eid, state, attrs in entity_list
    )
    log.info("Synced %d/%d entities to HA", ok, len(entity_list))
    return ok > 0


def main():
    config_path = sys.argv[1] if len(sys.argv) > 1 else "config.yaml"

    if not Path(config_path).exists():
        log.error("Config file not found: %s", config_path)
        log.error("Copy config.example.yaml to config.yaml and fill in your values.")
        sys.exit(1)

    cfg      = load_config(config_path)
    interval = cfg.get("sync", {}).get("interval_seconds", 60)

    log.info("Phone→HA sync started  (interval: %ds)", interval)
    log.info("Phone: %s:%d  →  HA: %s",
             cfg["phone"]["ip"], cfg["phone"].get("port", 8765),
             cfg["home_assistant"]["url"])

    while True:
        try:
            sync_once(cfg)
        except Exception as exc:
            log.error("Unexpected error during sync: %s", exc, exc_info=True)
        time.sleep(interval)


if __name__ == "__main__":
    main()
