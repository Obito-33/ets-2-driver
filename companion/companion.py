"""Forward real telemetry from a local ETS2 telemetry HTTP server to Roadlog."""
import os
import sys
import time
from datetime import datetime, timezone

import requests
from dotenv import load_dotenv

load_dotenv()
LOCAL_URL = os.getenv("ETS2_TELEMETRY_URL", "http://127.0.0.1:25555/api/ets2/telemetry")
SUPABASE_URL = os.getenv("SUPABASE_URL", "").rstrip("/")
ANON_KEY = os.getenv("SUPABASE_ANON_KEY", "")
ACCESS_TOKEN = os.getenv("SUPABASE_ACCESS_TOKEN", "")
POLL_SECONDS = max(2, int(os.getenv("POLL_SECONDS", "5")))


def number(v):
    return v if isinstance(v, (int, float)) and not isinstance(v, bool) else None


def select_payload(raw):
    """Only map fields with known units/names; don't infer GPS from game map coordinates."""
    truck = raw.get("truck") or {}
    job = raw.get("job") or {}
    speed = raw.get("speed_kmh")
    if speed is None:
        speed = truck.get("speed_kmh")
    return {
        "game": "ETS2",
        "speed_kmh": number(speed),
        "truck_name": truck.get("name") or raw.get("truck_name"),
        "job_source": job.get("source") or raw.get("job_source"),
        "job_destination": job.get("destination") or raw.get("job_destination"),
        # Coordinates are only accepted when the local telemetry provider explicitly supplies WGS84.
        "latitude": number(raw.get("latitude")),
        "longitude": number(raw.get("longitude")),
    }


def main():
    if not SUPABASE_URL or not ANON_KEY or not ACCESS_TOKEN:
        print("Set SUPABASE_URL, SUPABASE_ANON_KEY, and SUPABASE_ACCESS_TOKEN in companion/.env", file=sys.stderr)
        return 2
    ingest_url = f"{SUPABASE_URL}/functions/v1/telemetry-ingest"
    headers = {"apikey": ANON_KEY, "Authorization": f"Bearer {ACCESS_TOKEN}", "Content-Type": "application/json"}
    print(f"Roadlog telemetry companion started. Source: {LOCAL_URL}")
    print("Waiting for the local telemetry server. Press Ctrl+C to stop.")
    session = requests.Session()
    while True:
        try:
            response = session.get(LOCAL_URL, timeout=3)
            response.raise_for_status()
            raw = response.json()
            if not isinstance(raw, dict):
                raise ValueError("Telemetry response is not a JSON object")
            payload = select_payload(raw)
            # Avoid inserting events if the provider's response carries no live game fields.
            if all(payload[k] is None for k in ("speed_kmh", "truck_name", "job_source", "job_destination")):
                print("Telemetry server is reachable but has no supported live ETS2 fields yet.")
            else:
                sent = session.post(ingest_url, json=payload, headers=headers, timeout=10)
                if sent.status_code == 401:
                    print("Supabase access token expired. Update SUPABASE_ACCESS_TOKEN in .env.", file=sys.stderr)
                elif not sent.ok:
                    print(f"Upload failed ({sent.status_code}): {sent.text[:200]}", file=sys.stderr)
                else:
                    print(f"Telemetry sent at {datetime.now(timezone.utc).isoformat(timespec='seconds')}")
        except requests.RequestException as exc:
            print(f"Waiting for telemetry server: {exc}")
        except (ValueError, TypeError) as exc:
            print(f"Invalid telemetry response: {exc}", file=sys.stderr)
        time.sleep(POLL_SECONDS)


if __name__ == "__main__":
    raise SystemExit(main())
