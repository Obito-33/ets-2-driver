# JESUSTYSON ETS2 Driver Tracker

A source-aware driver profile dashboard for Steam, Euro Truck Simulator 2, American Truck Simulator, TruckersMP and TrucklineMP.

## Deploy

This repository is configured for Cloudflare Workers static assets. Create a Worker, connect this repository, and set these Worker secrets as needed:

- `STEAM_API_KEY` — optional; enables Steam summaries, vanity URL resolution and owned game data. Without it, search by SteamID64 still checks TruckersMP and TrucklineMP.
- `TRUCKLINEMP_API_KEY` — optional; increases TrucklineMP public API rate limits.

Deploy with Wrangler:

```sh
npx wrangler deploy
```

Or use the Cloudflare dashboard to connect the Git repository. The site is served from `public/`; API requests are handled by `src/worker.js`.

## Data and limitations

Steam playtime is recorded game time, not verified driving time. Public/private visibility and the source APIs determine which fields are available. TruckersMP and TrucklineMP are queried independently. HaulMP is marked **Integration pending** because no supported public API is configured. VTC history is displayed only when returned by a platform API; the app does not infer past memberships.

See [DEPLOYMENT.md](DEPLOYMENT.md) for setup and API notes.
