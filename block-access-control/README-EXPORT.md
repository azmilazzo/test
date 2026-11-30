# Block Access Control — exported from Lovable

Tengah ops dashboard (block access requests, check-ins / check-outs, staff
attendance). Original Lovable project: `95990551-8883-4722-9f7e-7249aabc8492`
("Block Access Control", created 2026-07-03, last edited 2026-11-29).

Exported 2026-11-30 by reading every file through the Lovable API.
106 source files cloned, plus the `.env` file as requested. That `.env`
holds only the Supabase project URL and publishable (anon) keys — the
same keys the published app already ships in the browser — and no
service-role key. Keep the service-role key out of git; set it only
in Vercel / your host's environment variables.

## Changes made for running outside Lovable

- `src/components/ops/AppLogo.tsx` — the logo used to be imported from a
  Lovable-hosted asset (`tengah-logo.jpg.asset.json`, a URL that only works
  on Lovable). The logo is now inlined as a data URI in
  `src/assets/tengah-logo-data.ts` (source image kept at
  `src/assets/tengah-logo.jpg` for reference).
- `.gitignore` — added `.env` / `.env.*` (except `.env.example`).
- `public/favicon.ico` is the original favicon. It is a binary file, so it
  is not included in a GitHub push made through the text-only push tool —
  upload it via the GitHub web UI (drag it into `block-access-control/public/`)
  or take it from the full ZIP copy. The app builds and runs without it;
  only the browser tab icon will be missing until then.

## Run it

```bash
bun install   # or: npm install
cp .env.example .env   # fill in your Supabase values
bun run dev   # or: npm run dev
```

Build: `bun run build` / `npm run build` — verified 2026-11-30.

## Deploy (free)

- Push this folder to GitHub, import the repo in Vercel (Hobby, free).
  TanStack Start deploys on Vercel with no extra config. If you push it
  as a subfolder (e.g. `block-access-control/` inside another repo),
  set Vercel's Root Directory to that folder.
- In Vercel, set the environment variables from `.env.example`
  (VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY, SUPABASE_SERVICE_ROLE_KEY).
- Database: resume / create your own free Supabase project and apply the
  migrations in `supabase/migrations/`. Supabase free projects pause
  after 7 days of low activity — resume them from the Supabase dashboard,
  or keep them awake with a daily read (e.g. a GitHub Action).

## What this export does NOT include

- The database rows (attendance, access requests, users). Export those
  from Supabase separately (SQL dump / CSV) after resuming the project.
- Lovable AI credits / Lovable Cloud hosting. This is a standalone copy.

## Vercel deployment notes (added 2026-11-30)
- Deployed as Vercel project `tengah-ops-dashboard` (team azmilazzos-projects) via the Vercel CLI, not the git integration — the Muse Vercel connection cannot access that team (403), so deploys are manual: `vercel --prod` from this folder.
- Env vars set in Vercel (production + preview): VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY, VITE_SUPABASE_PROJECT_ID, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_PROJECT_ID, SUPABASE_SERVICE_ROLE_KEY, NITRO_PRESET=vercel.
- Vercel blocks deploys of @tanstack/react-start below 1.168.60 (CVE-2026-102989 XSS). Fixed by bumping react-start to 1.168.60 plus the matching @tanstack/router-core 1.171.34 and @tanstack/react-router 1.170.42 — the TanStack packages must move together or the build fails with missing exports from router-core. Do not use the DANGEROUSLY_DEPLOY_VULNERABLE_TANSTACK_START_XSS bypass.
