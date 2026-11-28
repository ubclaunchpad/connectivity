# Server

This directory holds the server-side code.

- `frontend/` — Next.js and TypeScript web app. Run `npm ci` and `npm run dev` from `server/frontend`.
- `supabase/` — Postgres, Auth, Storage, and Edge Functions, configured for local development.
- `package.json` — pinned tooling for this directory, including the Supabase CLI.

See the [root README](../README.md) for setup.

## Supabase

Run all Supabase commands from `server/`. Install the pinned CLI first:

```bash
npm ci
npx supabase start
npx supabase status
```

The local API is at `http://127.0.0.1:54421` and Supabase Studio is at `http://127.0.0.1:54423`. These separate ports allow this Supabase project to run alongside another local Supabase project.

When you are finished, stop the local backend:

```bash
npx supabase stop
```

### Migrations

Schema changes live in `server/supabase/migrations/` as timestamped SQL files. Create them with `npx supabase migration new <name>`, then apply pending migrations locally with `npx supabase migration up`.

### Local reset

`npx supabase db reset` replaces all local database data, then replays all migrations and loads `server/supabase/seed.sql`. Seeding is enabled in `[db.seed]` in `server/supabase/config.toml`; keep seed data synthetic.

### Local test revision fixture

For database-only work, the SQL seed is sufficient. Local demo downloads also need the two seeded revision files in the private `test-revisions` bucket, which seeding does not populate. Clone [connectivity-tests](https://github.com/ubclaunchpad/connectivity-tests) alongside the `connectivity` checkout, so from `server/` it is at `../../connectivity-tests`, then check out the exact commit recorded in `test_revisions.source_commit_sha`. Upload the files from that checkout:

```bash
npx supabase storage cp ../../connectivity-tests/ping/run.sh ss:///test-revisions/ping/dddddddd-dddd-4ddd-8ddd-dddddddddddd/run.sh --content-type text/x-shellscript --experimental
npx supabase storage cp ../../connectivity-tests/ping/test.json ss:///test-revisions/ping/dddddddd-dddd-4ddd-8ddd-dddddddddddd/test.json --content-type application/json --experimental
npx supabase storage ls ss:///test-revisions/ping/dddddddd-dddd-4ddd-8ddd-dddddddddddd --recursive --experimental
```

The seeded `script_sha256` and `definition_sha256` values verify the uploaded bytes. The synthetic local probe fixture uses probe ID `bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb` and token `connectivity-local-probe-token`; do not reuse these outside local development. Re-run the uploads after `npx supabase db reset` before testing downloads.

### Publishing a test revision

Tests are authored in [connectivity-tests](https://github.com/ubclaunchpad/connectivity-tests). A change to a test is proposed and reviewed there as a pull request. After it merges, a maintainer publishes that test directory at the exact reviewed commit:

```bash
commit=<full 40-character merged commit SHA>
./scripts/publish-test-revision --repo ../../connectivity-tests --test-dir ping --commit "$commit"
```

The script reads `<test-dir>/run.sh` and `<test-dir>/test.json` from that commit with `git`, never from the working tree. It validates the manifest (`test_id`, `name`, and `metrics`, plus `map.default_metric` if present) and hashes both files with SHA-256. It then uploads them to `test-revisions/<test-dir>/<revision-id>/`, checks the stored bytes against the hashes, and registers the next `version_number` in `public.test_revisions`. If any step after the upload fails, it removes the uploaded files.

It prints the revision ID and version as JSON, with `"created": true` for a new revision. Publishing a commit that is already published for the test uploads nothing and prints the existing revision with `"created": false`. It refuses branch names, short SHAs, and a `test_id` already published from a different directory. Publishing only makes the revision available to assign. It does not change any probe's `desired_revision_id`; an operator does that separately.

By default it targets the local stack through `npx supabase status`. To target a different stack, set `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `SUPABASE_DB_URL` in the environment. Never commit those values.

The script needs `git`, `jq`, `curl`, and `psql`.

To check it end to end against the local stack, run the following from `server/` with Supabase running:

```bash
./scripts/check-publish-test-revision
```

It builds a temporary fixture copy of `connectivity-tests` from `../../connectivity-tests`, or clones the public repository if that path is missing. It then publishes a second Ping commit, compares both revisions' downloads to the committed files, repeats the publish, and confirms that commits missing `run.sh` or `test.json`, or with a manifest without `metrics`, produce no revision. It does not reset the database. It records the starting state and, when it exits, removes only what it added: revisions for its own fixture commits, their files, any seed files it uploaded, and the Ping `tests` row if it created one. It refuses to run against anything except a local `127.0.0.1` or `localhost` stack.

### Database tests

Database tests use pgTAP and live in `server/supabase/tests/database/`. With the local backend running, run them from `server/`:

```bash
npx supabase test db
```

Future migrations should add tests for their schema changes, constraints, functions, and RLS policies. Keep fixtures synthetic, and wrap tests in a transaction that rolls back.

If the frontend needs Supabase locally, copy `.env.example` to `.env.local` in `server/frontend` and use values from `npx supabase status` run in `server/`:

- `NEXT_PUBLIC_SUPABASE_URL` — the local API URL.
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` — the local publishable (anon) key.

## Playwright

Tests live in `server/frontend/`. From `server/frontend/`, install dependencies first:

```bash
npm ci
```

Run browser-free unit tests without installing Chromium or starting a server:

```bash
npm run test:unit
```

Run the browser-based end-to-end tests after installing Chromium and building the app:

```bash
npm run build
npx playwright install chromium
npm test
```
