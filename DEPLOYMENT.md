# Roadlog deployment

The site uses a Cloudflare Worker, static assets in `public/`, and a D1 database. Steam OpenID sign-in does not need a Steam Web API key. Job entries are entered manually; no TruckersHub account or API token is needed.

## Database setup

Apply these migrations to the D1 database in order:

1. `migrations/0001_portfolios.sql`
2. `migrations/0002_driver_logbook.sql`

The second migration creates private driver job records and daily login tracking. Back up the database before applying schema changes to an existing deployment.

## Deploy

From the repository root, use Wrangler with an authenticated Cloudflare account:

```sh
npx wrangler deploy
```

Check that the D1 database ID in `wrangler.toml` points to the intended database before publishing. The Worker uses the `DB` binding. Steam sign-in is configured for the production Worker origin in `src/worker.js`; update that origin if deploying to a different domain.

Automatic in-game job capture is not included. It would require a separate desktop tracker that reads ETS2 telemetry and securely sends completed jobs to the Worker.

