# ETS2 telemetry companion

The desktop companion forwards supported fields from a local telemetry HTTP server. Install a telemetry server/plugin compatible with ETS2 and confirm its local API endpoint and JSON fields first. This repository does not install or bundle third-party game plugins.

## Setup

1. Configure and run your ETS2 telemetry server. Its local HTTP server should be reachable on the PC running ETS2.
2. Deploy `supabase/functions/telemetry-ingest` and complete [SUPABASE_SETUP.md](SUPABASE_SETUP.md).
3. In a terminal, enter the `companion` folder and install Python 3.10+ dependencies:

   ```sh
   python -m venv .venv
   # Windows PowerShell: .venv\Scripts\Activate.ps1
   # macOS/Linux: source .venv/bin/activate
   pip install -r requirements.txt
   ```

4. Copy `.env.example` to `.env`. Set the project URL and public anon key, then provide a current access token for the driver account. Keep `.env` private; it is ignored by Git. Access tokens expire, so replace the token after expiry. Never use a service role key.
5. Set `ETS2_TELEMETRY_URL` to the local telemetry server endpoint. Default is `http://127.0.0.1:25555/api/ets2/telemetry`.
6. Run `python companion.py` while the game and telemetry server are running.

The adapter accepts a JSON object with explicit `speed_kmh` (or `truck.speed_kmh`), optional `truck.name`, optional `job.source` / `job.destination`, and optional WGS84 `latitude` and `longitude`. Check your provider's response before relying on its values. **The companion does not assume a unit conversion and does not convert ETS2 world coordinates into GPS.** Without explicit latitude/longitude from a provider, the live map stays empty. This avoids inventing a position.

The companion sends a small event every `POLL_SECONDS` (default five seconds) while supported telemetry is present. The Edge Function validates the token, numeric ranges, game identifier, and coordinate pair before storage. It never creates manual trips automatically in this first version; trip approval remains a separate human review step.

## Privacy and troubleshooting

- The local telemetry URL should remain bound to localhost; do not expose the game's telemetry server to the public internet.
- `Waiting for telemetry server` means the local endpoint is unreachable. Verify the plugin is installed, the game is running, and the port/path are correct.
- `no supported live fields` means the endpoint responded, but its JSON field names or units need an adapter update.
- A `401` means the Supabase user access token expired or is invalid.
- Telemetry status becomes connected only after an actual authenticated event is received.
