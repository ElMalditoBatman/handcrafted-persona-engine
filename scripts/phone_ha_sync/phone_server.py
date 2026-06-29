#!/usr/bin/env python3
"""
Phone data HTTP server — run this on your Android phone inside Termux.

Requirements:
  pkg install python termux-api
  (also install the "Termux:API" companion app from F-Droid or Play Store)

Usage:
  python phone_server.py [port]   # default port 8765

Endpoint:
  GET /data  →  JSON with battery, location, notifications, storage
"""

import json
import subprocess
import sys
import time
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer


# ---------------------------------------------------------------------------
# Caching layer — avoids blocking concurrent requests and hammering GPS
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


_battery_cache = _Cache(ttl=30)
_location_cache = _Cache(ttl=120)
_notification_cache = _Cache(ttl=30)
_storage_cache = _Cache(ttl=300)


# ---------------------------------------------------------------------------
# Data collectors
# ---------------------------------------------------------------------------

def _termux_api(cmd: list, timeout: int = 10):
    """Run a termux-api command and return parsed JSON, or None on failure."""
    try:
        result = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout)
        if result.returncode == 0 and result.stdout.strip():
            return json.loads(result.stdout)
    except (subprocess.TimeoutExpired, json.JSONDecodeError, FileNotFoundError):
        pass
    return None


def _fetch_battery() -> dict:
    raw = _termux_api(["termux-battery-status"])
    if not raw:
        return {}
    return {
        "level": raw.get("percentage"),
        "status": raw.get("status"),        # CHARGING | DISCHARGING | FULL | NOT_CHARGING
        "plugged": raw.get("plugged"),       # AC | USB | WIRELESS | UNPLUGGED
        "temperature_c": raw.get("temperature"),
        "health": raw.get("health"),
        "current_ua": raw.get("current"),
    }


def _fetch_location() -> dict:
    # Network provider gives a fast fix; fall back to GPS if needed
    raw = _termux_api(["termux-location", "-p", "network", "-r", "once"], timeout=15)
    if not raw:
        raw = _termux_api(["termux-location", "-p", "gps", "-r", "once"], timeout=20)
    if not raw:
        return {}
    return {
        "latitude": raw.get("latitude"),
        "longitude": raw.get("longitude"),
        "altitude_m": raw.get("altitude"),
        "accuracy_m": raw.get("accuracy"),
        "bearing_deg": raw.get("bearing"),
        "speed_ms": raw.get("speed"),
        "provider": raw.get("provider"),
    }


def _fetch_notifications() -> dict:
    raw = _termux_api(["termux-notification-list"])
    if not isinstance(raw, list):
        return {"count": 0, "apps": []}
    # Summarise by app rather than exposing full content
    apps: dict[str, int] = {}
    for n in raw:
        app = n.get("packageName", n.get("app", "unknown"))
        apps[app] = apps.get(app, 0) + 1
    return {"count": len(raw), "apps": apps}


def _fetch_storage() -> dict:
    try:
        result = subprocess.run(
            ["df", "-k", "/storage/emulated/0"],
            capture_output=True, text=True, timeout=5,
        )
        if result.returncode != 0:
            return {}
        lines = result.stdout.strip().splitlines()
        if len(lines) < 2:
            return {}
        parts = lines[1].split()
        total_kb = int(parts[1])
        used_kb = int(parts[2])
        free_kb = int(parts[3])
        return {
            "total_gb": round(total_kb / 1_048_576, 2),
            "used_gb": round(used_kb / 1_048_576, 2),
            "free_gb": round(free_kb / 1_048_576, 2),
            "used_percent": round(used_kb / total_kb * 100, 1) if total_kb else 0,
        }
    except (subprocess.TimeoutExpired, ValueError, IndexError):
        return {}


# ---------------------------------------------------------------------------
# HTTP handler
# ---------------------------------------------------------------------------

class PhoneDataHandler(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path not in ("/", "/data"):
            self.send_response(404)
            self.end_headers()
            return

        payload = {
            "timestamp": time.time(),
            "battery": _battery_cache.get(_fetch_battery),
            "location": _location_cache.get(_fetch_location),
            "notifications": _notification_cache.get(_fetch_notifications),
            "storage": _storage_cache.get(_fetch_storage),
        }
        body = json.dumps(payload, separators=(",", ":")).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, fmt, *args):
        # Keep stdout clean; errors still surface via the default stderr path
        pass


# ---------------------------------------------------------------------------
# Entry point
# ---------------------------------------------------------------------------

if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
    server = ThreadingHTTPServer(("0.0.0.0", port), PhoneDataHandler)
    print(f"[phone_server] listening on 0.0.0.0:{port}  —  GET /data for JSON")
    print(f"[phone_server] press Ctrl-C to stop")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n[phone_server] stopped")
