# Deployment and API setup

## Cloudflare Workers

The repository uses a static asset binding with a Worker API. Connect the repository to Cloudflare Workers Builds or deploy with Wrangler from the repository root. The Worker serves files from `public/` and handles `/api/driver`.

Set secrets in the Cloudflare dashboard (Worker → Settings → Variables and Secrets) or with Wrangler:

```sh
npx wrangler secret put STEAM_API_KEY
npx wrangler secret put TRUCKLINEMP_API_KEY
```

`STEAM_API_KEY` is optional for Steam profile, vanity resolution, and owned game calls. Without it, Steam data is skipped and multiplayer lookups still run from a SteamID64. Vanity URLs cannot be resolved without it. `TRUCKLINEMP_API_KEY` is optional; TrucklineMP documents anonymous public requests, while an API key raises rate limits. Never add secret values to source control.

## Integrations

- **Steam Web API:** summaries, vanity resolution, account creation date, online state, owned ETS2/ATS and recorded playtime. Private or unavailable game/profile data remains unavailable.
- **TruckersMP:** calls the public player endpoint with the SteamID64 and maps fields returned by that endpoint. API schema changes and source outages are reported per source.
- **TrucklineMP:** calls documented public profile, VTC membership, game-stats, achievements, and bans endpoints. When the profile permits, it shows recorded driving time, distance, live presence, recent daily activity, roles, and membership join dates; response fields not present stay unavailable.
- **HaulMP:** API unavailable / integration pending. No unsupported route or scraping is used.
- **VTC history:** displayed when membership objects are present in public API responses. Availability varies by source. This project does not infer prior membership.
- **Caching:** successful normalized lookups are cached at the Cloudflare edge for five minutes; upstream requests time out after eight seconds.

## Local preview

Use Wrangler locally to run the Worker and static files:

```sh
npx wrangler dev
```

Deploy:

```sh
npx wrangler deploy
```

The Steam secret must be set in the local Wrangler environment for Steam-backed features to work. The live platform API schemas should be verified against current API responses before relying on fields such as bans, VTC history, or distance. No combined kilometre total is calculated because units and duplicate counting cannot be verified across sources.
