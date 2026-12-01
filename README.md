# ADVANCED ETS2 DRIVER TRACKER

Roadlog is a responsive driver and fleet dashboard for Euro Truck Simulator 2. It combines a static vanilla HTML/CSS/JavaScript frontend with Supabase Auth, PostgreSQL, private Storage, and an Edge Function. A Python desktop companion can forward real game telemetry from a local ETS2 telemetry server.

## Included

- Landing, login, registration, dashboard, drivers, driver detail, trip submission, trip history, tracking status, live map, leaderboard, truck garage, analytics, admin review, settings, and 404 screens.
- Manual trip submissions with pending/approved/rejected review, optional private image evidence, cost tracking, and approval-aware dashboard totals.
- PostgreSQL schema and row level security; only approved deliveries count in the leaderboard.
- A small Python companion and authenticated Edge Function for telemetry. No service role key is exposed in the browser or companion.
- GitHub Pages workflow and deployment guides.

## Quick start

1. Create a Supabase project and apply [`migrations/0003_supabase_tracker.sql`](migrations/0003_supabase_tracker.sql) in its SQL Editor.
2. Put the project URL and public anon/publishable key in [`public/config.js`](public/config.js). This key is designed to be public; never use the service role key here.
3. Enable email/password sign-in in Supabase Authentication.
4. Serve `public/` from GitHub Pages. See [DEPLOYMENT.md](DEPLOYMENT.md).
5. Deploy the telemetry function if you want desktop tracking. See [SUPABASE_SETUP.md](SUPABASE_SETUP.md) and [TELEMETRY_SETUP.md](TELEMETRY_SETUP.md).

Without Supabase configuration, the landing and authentication setup screens still load, but account-backed pages require a project. No sample trips, drivers, or GPS positions are seeded into production.

## Pages

The interface is hash-routed for reliable GitHub Pages hosting. After signing in, open the left navigation to reach dashboard, drivers, trip submission/history, tracking, live map, leaderboard, garage, analytics, admin review, and settings. Sign-in, registration, landing, and not-found screens are available before authentication.

## Existing project history

The earlier `advanced-ets2-tracker` branch contained a Roadlog manual logbook backed by Cloudflare D1. This branch preserves its delivery-logbook direction and builds the requested Supabase implementation on that history. The repository's `main` branch had subsequent deletion commits; this implementation is on `feature/advanced-ets2-driver-tracker`.
