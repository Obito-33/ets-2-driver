# ROADLOG — ETS2 Driver Logbook

A daily delivery logbook for Euro Truck Simulator drivers. Drivers sign in with Steam, record completed jobs and trip costs, and see their distance, income, expenses, and net profit.

## Features

- Steam OpenID sign-in identifies each driver's private logbook. It does not need a Steam Web API key.
- Job entries are linked to the authenticated SteamID64 and are private to that driver.
- Record route, cargo, truck, distance, income, fuel, toll, ferry, and repair costs.
- Net profit is calculated from job income minus recorded trip costs.
- Daily sign-in streak and delivery history are shown on the dashboard.
- Optional driver profiles can be published separately and saved as PDF from the browser's print dialog.

## Deploy

The site is served from `public/`; API and Steam OpenID routes run in `src/worker.js`. Driver profiles, hashed login sessions, job logs and daily login records are stored in Cloudflare D1.

Apply `migrations/0001_portfolios.sql` and then `migrations/0002_driver_logbook.sql` to the D1 database, then deploy the Worker from the connected GitHub repository. No Steam API key or TruckersHub token is required. Job details are entered manually; automatic game tracking would require a separate desktop tracker integration.
