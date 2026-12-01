# ROADFOLIO — ETS2 Driver Portfolio

A public portfolio site for Euro Truck Simulator drivers. Anyone can sign in with Steam, create their own page, choose what to publish, and share a personal link.

## Features

- Steam OpenID sign-in verifies who owns each portfolio. It does not need a Steam Web API key.
- Each driver edits only the profile linked to their authenticated SteamID64.
- Portfolios are private until their owner chooses to publish them.
- Public pages use the URL \`/driver/<SteamID64>\`.
- Steam playtime is not fetched automatically. A Steam Web API key is only needed for a future automatic stats integration.

## Deploy

The site is served from \`public/\`; API and Steam OpenID routes run in \`src/worker.js\`. Portfolio records and hashed login sessions are kept in the Cloudflare D1 database \`ets2-driver-portfolios\`.

Apply the database schema once in D1 Console by running \`migrations/0001_portfolios.sql\`, then deploy the Worker from the connected GitHub repository. No Steam API key or other sign-in secret is required.
