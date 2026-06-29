#!/usr/bin/env python3
"""
Phone data HTTP server — run this on your Android phone inside Termux.

Requirements:
  pkg install python termux-api
  (also install the "Termux:API" companion app from F-Droid or Play Store)

Android permissions to grant manually:
  - Location → Allow all the time       (Settings → Apps → Termux:API → Permissions)
  - Notification Access                  (Settings → Notifications → Notification access)
  - Phone / Call Log                     (Settings → Apps → Termux:API → Permissions)
  - Storage                              (Settings → Apps → Termux → Permissions)

Usage:
  python phone_server.py [port]   # default port 8765

Endpoint:
  GET /data  →  JSON snapshot of all sensors
"""

import json
import re
import subprocess
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer


# ---------------------------------------------------------------------------
# Cache — avoids blocking concurrent requests and batters slow data sources
# ---------------------------------------------------------------------------

class _Cache:
    def __init__(self, ttl: float):
        self._ttl = ttl
        self._value = None
        self._expires = 0.0
        self._lock = threading.Lock()

    def get(self, fetch_fn):
        with self._lock:
            now = time.monotonic()
            if now >= self._expires:
                self._value = fetch_fn()
                self._expires = now + self._ttl
            return self._value


_caches = {
    "battery":       _Cache(ttl=30),
    "location":      _Cache(ttl=120),
    "notifications": _Cache(ttl=30),
    "storage":       _Cache(ttl=300),
    "wifi":          _Cache(ttl=30),
    "cell":          _Cache(ttl=60),
    "sensors":       _Cache(ttl=60),
    "system":        _Cache(ttl=30),
    "volume":        _Cache(ttl=30),
    "media":         _Cache(ttl=15),
    "calls":         _Cache(ttl=120),
    "bluetooth":     _Cache(ttl=30),
}


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _api(cmd: list, timeout: int = 10):
    """Run a termux-api command, return parsed JSON or None."""
    try:
        r = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout)
        if r.returncode == 0 and r.stdout.strip():
            return json.loads(r.stdout)
    except (subprocess.TimeoutExpired, json.JSONDecodeError, FileNotFoundError):
        pass
    return None


def _shell(cmd: list, timeout: int = 5) -> str:
    """Run a shell command, return stdout text or empty string."""
    try:
        r = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout)
        return r.stdout if r.returncode == 0 else ""
    except (subprocess.TimeoutExpired, FileNotFoundError):
        return ""


def _read(path: str) -> str:
    try:
        with open(path) as f:
            return f.read()
    except OSError:
        return ""


# ---------------------------------------------------------------------------
# Data collectors
# ---------------------------------------------------------------------------

def _fetch_battery() -> dict:
    raw = _api(["termux-battery-status"])
    if not raw:
        return {}
    return {
        "level":          raw.get("percentage"),
        "status":         raw.get("status"),       # CHARGING|DISCHARGING|FULL|NOT_CHARGING
        "plugged":        raw.get("plugged"),       # AC|USB|WIRELESS|UNPLUGGED
        "temperature_c":  raw.get("temperature"),
        "health":         raw.get("health"),
        "current_ua":     raw.get("current"),
    }


def _fetch_location() -> dict:
    raw = _api(["termux-location", "-p", "network", "-r", "once"], timeout=15)
    if not raw:
        raw = _api(["termux-location", "-p", "gps", "-r", "once"], timeout=20)
    if not raw:
        return {}
    return {
        "latitude":    raw.get("latitude"),
        "longitude":   raw.get("longitude"),
        "altitude_m":  raw.get("altitude"),
        "accuracy_m":  raw.get("accuracy"),
        "bearing_deg": raw.get("bearing"),
        "speed_ms":    raw.get("speed"),
        "provider":    raw.get("provider"),
    }


def _fetch_notifications() -> dict:
    raw = _api(["termux-notification-list"])
    if not isinstance(raw, list):
        return {"count": 0, "apps": {}}
    apps: dict[str, int] = {}
    for n in raw:
        app = n.get("packageName", n.get("app", "unknown"))
        apps[app] = apps.get(app, 0) + 1
    return {"count": len(raw), "apps": apps}


def _fetch_storage() -> dict:
    out = _shell(["df", "-k", "/storage/emulated/0"])
    lines = out.strip().splitlines()
    if len(lines) < 2:
        return {}
    try:
        parts = lines[1].split()
        total_kb, used_kb, free_kb = int(parts[1]), int(parts[2]), int(parts[3])
        return {
            "total_gb":    round(total_kb / 1_048_576, 2),
            "used_gb":     round(used_kb  / 1_048_576, 2),
            "free_gb":     round(free_kb  / 1_048_576, 2),
            "used_percent": round(used_kb / total_kb * 100, 1) if total_kb else 0,
        }
    except (ValueError, IndexError):
        return {}


def _fetch_wifi() -> dict:
    raw = _api(["termux-wifi-connectioninfo"])
    if not raw:
        return {"connected": False}
    ssid = raw.get("ssid", "")
    connected = bool(ssid) and ssid not in ("<unknown ssid>", "")
    return {
        "connected":      connected,
        "ssid":           ssid if connected else None,
        "rssi":           raw.get("rssi"),
        "link_speed_mbps": raw.get("link_speed_mbps"),
        "frequency_mhz":  raw.get("frequency_mhz"),
        "ip":             raw.get("ip"),
    }


def _fetch_cell() -> dict:
    cells = _api(["termux-telephony-cellinfo"]) or []
    dev   = _api(["termux-telephony-deviceinfo"]) or {}

    # Pick the registered cell (or first entry)
    primary = next((c for c in cells if c.get("registered")), cells[0] if cells else {})

    return {
        "network_type":  primary.get("type"),
        "signal_dbm":    primary.get("dbm") or primary.get("rssi"),
        "signal_level":  primary.get("level"),
        "registered":    primary.get("registered"),
        "operator":      dev.get("network_operator_name"),
        "roaming":       dev.get("network_roaming"),
        "data_state":    dev.get("data_state"),
        "phone_type":    dev.get("phone_type"),
    }


def _fetch_sensor_value(name: str) -> float | None:
    """Get a single reading from a named physical sensor."""
    raw = _api(["termux-sensor", "-s", name, "-n", "1"], timeout=8)
    # Response is either a dict or a list with one dict
    if isinstance(raw, list) and raw:
        raw = raw[0]
    if isinstance(raw, dict):
        values = raw.get("values") or []
        if values:
            return values[0]
    return None


def _fetch_sensors() -> dict:
    result = {}
    checks = [
        ("light_lux",     "Light"),
        ("proximity_cm",  "Proximity"),
        ("steps",         "Step Counter"),
        ("pressure_hpa",  "Pressure"),
        ("humidity_pct",  "Relative Humidity"),
    ]
    for key, sensor_name in checks:
        val = _fetch_sensor_value(sensor_name)
        if val is not None:
            result[key] = round(val, 2)
    return result


def _fetch_system() -> dict:
    result = {}

    # RAM — /proc/meminfo
    meminfo = _read("/proc/meminfo")
    if meminfo:
        def _mem(field):
            m = re.search(rf"^{field}:\s+(\d+)", meminfo, re.MULTILINE)
            return int(m.group(1)) if m else None
        total = _mem("MemTotal")
        avail = _mem("MemAvailable")
        if total and avail:
            used = total - avail
            result["ram_total_mb"]    = round(total / 1024, 1)
            result["ram_available_mb"] = round(avail / 1024, 1)
            result["ram_used_mb"]     = round(used  / 1024, 1)
            result["ram_used_pct"]    = round(used  / total * 100, 1)

    # Load averages — /proc/loadavg
    loadavg = _read("/proc/loadavg").split()
    if len(loadavg) >= 3:
        result["load_1min"]  = float(loadavg[0])
        result["load_5min"]  = float(loadavg[1])
        result["load_15min"] = float(loadavg[2])

    # Network traffic — /proc/net/dev; prefer wlan0, then rmnet0
    netdev = _read("/proc/net/dev")
    if netdev:
        preferred = ["wlan0", "rmnet0", "rmnet_data0", "eth0"]
        for iface in preferred:
            m = re.search(rf"^\s*{iface}:\s+(\d+)\s+\d+\s+\d+\s+\d+\s+\d+\s+\d+\s+\d+\s+\d+\s+(\d+)",
                          netdev, re.MULTILINE)
            if m:
                result["net_rx_bytes"]  = int(m.group(1))
                result["net_tx_bytes"]  = int(m.group(2))
                result["net_interface"] = iface
                break

    return result


def _fetch_volume() -> dict:
    raw = _api(["termux-volume"])
    if not isinstance(raw, list):
        return {}
    result = {}
    for entry in raw:
        stream = entry.get("stream", "").lower()
        if stream:
            result[stream] = {
                "level": entry.get("volume"),
                "max":   entry.get("max_volume"),
            }
    return result


def _fetch_media() -> dict:
    raw = _api(["termux-media-player", "info"])
    if not raw:
        return {"status": "unknown"}
    # Normalise: some builds return a string, others a dict
    if isinstance(raw, str):
        return {"status": raw.lower()}
    return {
        "status": raw.get("status", "unknown"),
        "title":  raw.get("track") or raw.get("title"),
        "artist": raw.get("artist"),
        "album":  raw.get("album"),
    }


def _fetch_calls() -> dict:
    raw = _api(["termux-call-log", "-l", "1"])
    if not isinstance(raw, list) or not raw:
        return {}
    last = raw[0]
    return {
        "type":       last.get("type"),        # INCOMING|OUTGOING|MISSED
        "name":       last.get("name"),
        "number":     last.get("number"),
        "duration_s": last.get("duration"),
        "date":       last.get("date"),
    }


def _fetch_bluetooth() -> dict:
    # Power state
    bt_state = _shell(["settings", "get", "global", "bluetooth_on"]).strip()
    enabled = bt_state == "1"
    result = {"enabled": enabled, "connected_devices": [], "connected_count": 0}
    if not enabled:
        return result

    # Connected devices via dumpsys (works without root on most Android versions)
    dump = _shell(["dumpsys", "bluetooth_manager"], timeout=8)
    if not dump:
        return result

    connected: set[str] = set()

    # Android ≤11 pattern: "name: Foo\n  ...state: connected"
    for m in re.finditer(r"name:\s*(.+)\n(?:.*\n){0,5}?.*\bstate:\s*connected\b",
                         dump, re.IGNORECASE):
        name = m.group(1).strip().strip('"')
        if name and name.lower() not in ("null", ""):
            connected.add(name)

    # Android 12+ pattern: "name: Foo" near "connectionState=2"
    blocks = re.split(r"\n(?=\s{0,4}\w)", dump)
    for block in blocks:
        if "connectionState=2" in block or "mConnectionState=2" in block:
            m = re.search(r"name:\s*(.+)", block)
            if m:
                name = m.group(1).strip().strip('"')
                if name and name.lower() not in ("null", ""):
                    connected.add(name)

    result["connected_devices"] = sorted(connected)
    result["connected_count"]   = len(connected)
    return result


# ---------------------------------------------------------------------------
# HTTP handler
# ---------------------------------------------------------------------------

class PhoneDataHandler(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path not in ("/", "/data"):
            self.send_response(404)
            self.end_headers()
            return

        c = _caches
        payload = {
            "timestamp":     time.time(),
            "battery":       c["battery"].get(_fetch_battery),
            "location":      c["location"].get(_fetch_location),
            "notifications": c["notifications"].get(_fetch_notifications),
            "storage":       c["storage"].get(_fetch_storage),
            "wifi":          c["wifi"].get(_fetch_wifi),
            "cell":          c["cell"].get(_fetch_cell),
            "sensors":       c["sensors"].get(_fetch_sensors),
            "system":        c["system"].get(_fetch_system),
            "volume":        c["volume"].get(_fetch_volume),
            "media":         c["media"].get(_fetch_media),
            "last_call":     c["calls"].get(_fetch_calls),
            "bluetooth":     c["bluetooth"].get(_fetch_bluetooth),
        }
        body = json.dumps(payload, separators=(",", ":")).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, fmt, *args):
        pass


# ---------------------------------------------------------------------------
# Entry point
# ---------------------------------------------------------------------------

if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
    server = ThreadingHTTPServer(("0.0.0.0", port), PhoneDataHandler)
    print(f"[phone_server] listening on 0.0.0.0:{port}  —  GET /data for JSON")
    print("[phone_server] press Ctrl-C to stop")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n[phone_server] stopped")
