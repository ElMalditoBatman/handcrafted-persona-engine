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
    # Validate required keys
    for key in ("phone", "home_assistant"):
        if key not in cfg:
            raise KeyError(f"Missing required config section: {key}")
    if "ip" not in cfg["phone"]:
        raise KeyError("Missing phone.ip in config")
    if "url" not in cfg["home_assistant"]:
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

def post_ha_state(
    ha_url: str,
    token: str,
    entity_id: str,
    state: str,
    attributes: dict,
) -> bool:
    headers = {
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json",
    }
    try:
        resp = requests.post(
            f"{ha_url}/api/states/{entity_id}",
            headers=headers,
            json={"state": state, "attributes": attributes},
            timeout=10,
        )
        resp.raise_for_status()
        return True
    except requests.RequestException as exc:
        log.warning("HA post failed for %s: %s", entity_id, exc)
        return False


# ---------------------------------------------------------------------------
# Sensor mapping: raw phone JSON → HA entity tuples
# ---------------------------------------------------------------------------

def _sensor(entity_id: str, state, attrs: dict):
    return entity_id, str(state), attrs


def build_states(data: dict, prefix: str) -> list[tuple[str, str, dict]]:
    states = []
    p = prefix

    # --- Battery ---
    bat = data.get("battery", {})
    if bat.get("level") is not None:
        states.append(_sensor(
            f"sensor.{p}_battery_level", bat["level"],
            {"unit_of_measurement": "%", "device_class": "battery",
             "friendly_name": "Phone Battery Level"},
        ))
    if bat.get("status"):
        states.append(_sensor(
            f"sensor.{p}_battery_status", bat["status"].lower(),
            {"friendly_name": "Phone Battery Status", "icon": "mdi:battery-charging"},
        ))
    if bat.get("plugged"):
        states.append(_sensor(
            f"sensor.{p}_charging_source", bat["plugged"].lower(),
            {"friendly_name": "Phone Charging Source", "icon": "mdi:power-plug"},
        ))
    if bat.get("temperature_c") is not None:
        states.append(_sensor(
            f"sensor.{p}_battery_temperature", round(bat["temperature_c"], 1),
            {"unit_of_measurement": "°C", "device_class": "temperature",
             "friendly_name": "Phone Battery Temperature"},
        ))

    # --- Location ---
    loc = data.get("location", {})
    if loc.get("latitude") is not None and loc.get("longitude") is not None:
        lat = round(loc["latitude"], 6)
        lon = round(loc["longitude"], 6)
        # device_tracker entity shows up on the HA map
        states.append(_sensor(
            f"device_tracker.{p}", "not_home",
            {
                "latitude": lat,
                "longitude": lon,
                "gps_accuracy": round(loc.get("accuracy_m") or 0, 1),
                "friendly_name": "My Phone",
                "source_type": "gps",
            },
        ))
        states.append(_sensor(
            f"sensor.{p}_latitude", lat,
            {"friendly_name": "Phone Latitude", "icon": "mdi:map-marker"},
        ))
        states.append(_sensor(
            f"sensor.{p}_longitude", lon,
            {"friendly_name": "Phone Longitude", "icon": "mdi:map-marker"},
        ))
        if loc.get("accuracy_m") is not None:
            states.append(_sensor(
                f"sensor.{p}_gps_accuracy", round(loc["accuracy_m"], 1),
                {"unit_of_measurement": "m", "friendly_name": "Phone GPS Accuracy",
                 "icon": "mdi:crosshairs-gps"},
            ))
        if loc.get("altitude_m") is not None:
            states.append(_sensor(
                f"sensor.{p}_altitude", round(loc["altitude_m"], 1),
                {"unit_of_measurement": "m", "friendly_name": "Phone Altitude"},
            ))
        if loc.get("speed_ms") is not None:
            states.append(_sensor(
                f"sensor.{p}_speed", round(loc["speed_ms"], 2),
                {"unit_of_measurement": "m/s", "friendly_name": "Phone Speed",
                 "icon": "mdi:speedometer"},
            ))

    # --- Notifications ---
    notif = data.get("notifications", {})
    if "count" in notif:
        states.append(_sensor(
            f"sensor.{p}_notification_count", notif["count"],
            {"friendly_name": "Phone Notification Count", "icon": "mdi:bell",
             "apps": notif.get("apps", {})},
        ))

    # --- Storage ---
    storage = data.get("storage", {})
    if storage.get("total_gb") is not None:
        states.append(_sensor(
            f"sensor.{p}_storage_used_gb", storage["used_gb"],
            {"unit_of_measurement": "GB", "friendly_name": "Phone Storage Used",
             "icon": "mdi:harddisk"},
        ))
        states.append(_sensor(
            f"sensor.{p}_storage_free_gb", storage["free_gb"],
            {"unit_of_measurement": "GB", "friendly_name": "Phone Storage Free",
             "icon": "mdi:harddisk"},
        ))
        states.append(_sensor(
            f"sensor.{p}_storage_total_gb", storage["total_gb"],
            {"unit_of_measurement": "GB", "friendly_name": "Phone Storage Total",
             "icon": "mdi:harddisk"},
        ))
        states.append(_sensor(
            f"sensor.{p}_storage_used_pct", storage["used_percent"],
            {"unit_of_measurement": "%", "friendly_name": "Phone Storage Used %",
             "icon": "mdi:harddisk"},
        ))

    return states


# ---------------------------------------------------------------------------
# Sync loop
# ---------------------------------------------------------------------------

def sync_once(cfg: dict) -> bool:
    phone_cfg = cfg["phone"]
    ha_cfg = cfg["home_assistant"]
    prefix = cfg.get("sync", {}).get("entity_prefix", "phone")

    phone_url = (
        f"http://{phone_cfg['ip']}:{phone_cfg.get('port', 8765)}/data"
    )
    data = fetch_phone_data(phone_url, timeout=phone_cfg.get("timeout", 10))
    if data is None:
        return False

    ha_url = ha_cfg["url"].rstrip("/")
    token = ha_cfg["token"]
    states = build_states(data, prefix)

    ok = sum(
        post_ha_state(ha_url, token, eid, state, attrs)
        for eid, state, attrs in states
    )
    log.info("Synced %d/%d entities to HA", ok, len(states))
    return ok > 0


def main():
    config_path = sys.argv[1] if len(sys.argv) > 1 else "config.yaml"

    if not Path(config_path).exists():
        log.error("Config file not found: %s", config_path)
        log.error("Copy config.example.yaml to config.yaml and fill in your values.")
        sys.exit(1)

    cfg = load_config(config_path)
    interval = cfg.get("sync", {}).get("interval_seconds", 60)

    log.info("Phone→HA sync started  (interval: %ds)", interval)
    log.info(
        "Phone: %s:%d  →  HA: %s",
        cfg["phone"]["ip"],
        cfg["phone"].get("port", 8765),
        cfg["home_assistant"]["url"],
    )

    while True:
        try:
            sync_once(cfg)
        except Exception as exc:
            log.error("Unexpected error during sync: %s", exc, exc_info=True)
        time.sleep(interval)


if __name__ == "__main__":
    main()
