# Supabase setup

## 1. Create the project and schema

Create a Supabase project, then paste and run `migrations/0003_supabase_tracker.sql` in **SQL Editor**. It creates profile, trip, truck, and telemetry tables, the leaderboard view, row level security, a signup trigger, and the private `trip-evidence` bucket.

Enable **Email** sign-in under Authentication → Providers. Configure the site's allowed redirect URLs if email confirmation is enabled. The application uses email/password sign-in.

## 2. Configure the website

Copy the Supabase project URL and public anon/publishable key from Project Settings → API into `public/config.js`:

```js
window.ETS2_CONFIG = {
  supabaseUrl: "https://YOUR_PROJECT.supabase.co",
  supabaseAnonKey: "YOUR_PUBLIC_ANON_KEY"
};
```

The public anon key is safe to ship with a browser app when RLS is enabled. **Never put `service_role` in the website or desktop companion.**

## 3. Assign the first fleet admin

Register your driver account, then run this in SQL Editor using the account email:

```sql
update public.profiles p
set role = 'admin'
from auth.users u
where u.id = p.id and u.email = 'YOUR_ACCOUNT_EMAIL';
```

Only a project owner should assign admin roles. The browser role field is not client-editable.

## 4. Deploy telemetry ingest (optional)

Install and authenticate the Supabase CLI, link the project, then deploy:

```sh
supabase login
supabase link --project-ref YOUR_PROJECT_REF
supabase functions deploy telemetry-ingest
```

The function verifies the caller's Supabase access token and writes only for that authenticated driver using the server-side service role. Configure Edge Function secrets through Supabase; the platform supplies `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` to deployed functions. Never copy the service key into this repository.

## Security model

- Drivers can read their own trips and submit only pending records.
- Admins can read and review trips.
- The driver role is restricted by column-level SQL grants.
- Evidence is private; object paths are scoped to the driver's auth UUID. Admins can read evidence through signed URLs.
- Telemetry rows can be inserted only through the authenticated Edge Function.
- The leaderboard view exposes aggregate totals for approved trips.
