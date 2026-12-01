# Deployment

## GitHub Pages

1. In the repository settings, open **Pages** and set the source to **GitHub Actions**.
2. Merge this feature branch into `main` to publish automatically. `.github/workflows/pages.yml` publishes the static `public/` directory on pushes to `main` and on manual runs.
3. If you are deploying from a different branch, change the workflow's push branch filter.
4. Configure Supabase using [SUPABASE_SETUP.md](SUPABASE_SETUP.md).

The frontend uses hash routes and relative assets so it works at a repository subpath. Set the Supabase URL and public anon key in `public/config.js` before deployment. The anon key is public; database policies enforce access. Never put a service role key in frontend files.

## Supabase

Apply `migrations/0003_supabase_tracker.sql`. Configure email/password authentication and deploy `supabase/functions/telemetry-ingest`. No secrets or actual project credentials are committed. See [SUPABASE_SETUP.md](SUPABASE_SETUP.md).

## Operational notes

- The repository has no configured Supabase project credentials. Authentication, database access, evidence upload, and telemetry ingest are not live until configured.
- GitHub Pages publishes the frontend only; Supabase remains a separate backend.
- Use HTTPS for the deployed site and telemetry function.
- Do not use public Storage for trip evidence. The migration creates a private bucket.
