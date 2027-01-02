# Backend

Express 5 + TypeScript API for Mergio. The sync worker, the scoring queue and the email
delivery worker run inside this process unless you turn the worker off.

## Run the API

From the repository root:

```bash
pnpm install
pnpm db:generate
cp apps/backend/.env.example apps/backend/.env   # fill in the values you need
pnpm --filter backend dev
```

The API listens on `http://localhost:4000` by default (`PORT` in `apps/backend/.env`).
`pnpm --filter backend build` compiles it, and `pnpm --filter backend start` runs the build.

`docker-compose.yml` at the root starts PostgreSQL and Redis for local work. The database
URL and the Redis URL go in the same `.env` file; see `.env.example` for every setting and
for the GitHub App keys the sync worker needs.

## Run the worker

The worker runs inside the API by default. To run it separately, set `RUN_WORKER="false"`
in the API's environment, then start it in another terminal:

```bash
pnpm --filter backend worker        # development
pnpm --filter backend start:worker  # after a build
```

## Scripts

All commands run from the repository root. `requires` lists what must be running or set
before the script can do its work.

| Command | What it does | Requires |
|---|---|---|
| `pnpm --filter backend dev` | Starts the API with `tsx watch`. | PostgreSQL, `.env` |
| `pnpm --filter backend build` | Builds the API and the worker with `tsup`. | — |
| `pnpm --filter backend start` | Runs the built API. | build, PostgreSQL, `.env` |
| `pnpm --filter backend worker` | Runs only the queue worker (sync, scoring, email). | PostgreSQL, Redis, `.env` |
| `pnpm --filter backend start:worker` | Runs the built worker. | build, PostgreSQL, Redis, `.env` |
| `pnpm --filter backend season:window <start> <end>` | Sets the active season's contribution window (IST days) and rescores every PR in it. With no dates it prints the current window. | PostgreSQL, `.env` |
| `pnpm --filter backend resync [owner/name]` | Queues a reconciliation of one tracked repo, or of every tracked repo in the active season. | worker running |
| `pnpm --filter backend export:registrations` | Writes every registration to stdout as CSV, one row per person and role. The root alias is `pnpm export:registrations`; redirect it to a file. | PostgreSQL, `.env` |
| `pnpm --filter backend colleges:import <file.csv> [--dry-run]` | Upserts colleges from a CSV by `(source, sourceId)` and matches existing profiles. The header columns are listed at the top of `src/scripts/colleges-import.ts`. | PostgreSQL, worker for matching |
| `pnpm --filter backend colleges:seed-api [--dry-run] [--limit=500]` | Seeds curated AICTE colleges from the public institutions API, then matches profiles. Safe to re-run. | PostgreSQL, network, worker |
| `pnpm --filter backend leaderboard:seed [--users 20000] [--yes]` | Makes a development-only `loadtest` season the active one, with 300 colleges and 20,000 users. `--drop` removes it and reactivates the previous season. | PostgreSQL, `NODE_ENV` not `production` |
| `pnpm --filter backend leaderboard:verify [--rebuild]` | Compares every live Redis board with a fresh SQL computation, rank by rank. Exits 1 on a mismatch. `--rebuild` rebuilds each board first. | PostgreSQL, Redis, active season |
| `pnpm --filter backend leaderboard:load [--base URL] [--requests 2000] [--concurrency 20]` | Load-tests the leaderboard API (overall, weekly, search, filters, colleges) and reports latency. | seeded season, web app running |

### Examples

```bash
# Save every registration to a CSV file
pnpm --filter backend export:registrations > registrations.csv

# Show the season window, then change it
pnpm --filter backend season:window
pnpm --filter backend season:window 2026-12-01 2026-12-31

# Resync every tracked repo, or only one
pnpm --filter backend resync
pnpm --filter backend resync owner/name

# Preview a college import before writing anything
pnpm --filter backend colleges:import colleges.csv --dry-run
pnpm --filter backend colleges:seed-api --dry-run

# Rebuild the leaderboards, then verify them
pnpm --filter backend leaderboard:verify --rebuild

# Seed load-test data, run the load test, then remove the data
pnpm --filter backend leaderboard:seed --users 20000
pnpm --filter backend leaderboard:load --requests 2000 --concurrency 20
pnpm --filter backend leaderboard:seed --drop
```

Scripts that change season or college data write to the database in `DATABASE_URL`, so check it
first and use `--dry-run` where it is available. Never commit `.env` files.

## Test and lint

```bash
pnpm --filter backend lint
pnpm --filter backend check-types
pnpm --filter backend test
pnpm --filter backend test:integration   # needs the services in .env
```
