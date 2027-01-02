

\# Backend



The Mergio backend is an Express.js API built with TypeScript. It uses Prisma for database access and includes a background worker for processing synchronization jobs.



\## Running the API



From the repository root, start the backend in development mode:



```bash

pnpm --filter backend dev

```



This starts the API using `tsx` watch mode. The server listens on the port configured in the environment.



For production, build and start the backend:



```bash

pnpm --filter backend build

pnpm --filter backend start

```



\## Running the Worker



The worker processes background synchronization jobs.



To run it separately in development:



```bash

pnpm --filter backend worker

```



To run it separately in production:



```bash

pnpm --filter backend start:worker

```



When deploying the API and worker separately, set `RUN\_WORKER=false` on the API so the worker is not started inside the API process.



By default, the API starts the worker when `RUN\_WORKER` is enabled.



\## Available Scripts



Run these commands from the repository root using `pnpm --filter backend <script>` unless otherwise specified.



\### Development and validation



| Script | Description |

|---|---|

| `dev` | Starts the API in development mode with file watching. |

| `build` | Builds the backend for production using tsup. |

| `start` | Starts the built production API. |

| `lint` | Runs ESLint on the `src` directory with no warnings allowed. |

| `check-types` | Checks TypeScript types without emitting files. |

| `test` | Runs backend unit tests. |

| `test:integration` | Runs backend integration tests using the environment file. |

| `worker` | Starts the background worker in development mode. |

| `start:worker` | Starts the built production worker. |



\### Operational scripts



| Script | Description |

|---|---|

| `export:registrations` | Exports registrations to CSV on standard output, with one row per person and role. |

| `season:window` | Displays or updates the active season's contribution window and rescores its pull requests. Dates use IST calendar days. |

| `resync` | Queues reconciliation jobs for all tracked repositories in the active season or for a specified `owner/name` repository. The worker must be running. |

| `colleges:import` | Imports colleges from a CSV file into the curated list and matches existing profiles. Supports `--dry-run`. |

| `colleges:seed-api` | Seeds curated AICTE colleges from the institutions API in batches. Supports `--dry-run` and `--limit=500`. |

| `leaderboard:verify` | Compares live Redis leaderboards with fresh SQL calculations. Supports `--rebuild`. |

| `leaderboard:seed` | Creates development-only leaderboard load-test data. Supports `--users`, `--yes`, and `--drop`. |

| `leaderboard:load` | Runs a load test against the leaderboard API. Supports `--base`, `--requests`, and `--concurrency`. |



\## Operational Script Examples



\### Export registrations



```bash

pnpm --filter backend export:registrations > registrations.csv

```



\### Update the season window



```bash

pnpm --filter backend season:window 2026-12-01 2026-12-31

```



\### Resynchronize repositories



```bash

pnpm --filter backend resync

```



For a specific repository:



```bash

pnpm --filter backend resync owner/name

```



\### Import colleges from CSV



```bash

pnpm --filter backend colleges:import colleges.csv --dry-run

```



\### Seed colleges from the API



```bash

pnpm --filter backend colleges:seed-api --dry-run

```



\### Verify leaderboards



```bash

pnpm --filter backend leaderboard:verify

```



To rebuild boards before verification:



```bash

pnpm --filter backend leaderboard:verify --rebuild

```



\### Seed leaderboard load-test data



```bash

pnpm --filter backend leaderboard:seed --users 20000

```



To remove the load-test season:



```bash

pnpm --filter backend leaderboard:seed --drop

```



\### Load test the leaderboard API



```bash

pnpm --filter backend leaderboard:load --requests 2000 --concurrency 20

```



The load test should run against a seeded season with the web application running.



\## Testing and Type Checking



Run the following commands from the repository root:



```bash

pnpm --filter backend lint

pnpm --filter backend check-types

pnpm --filter backend test

```



Run integration tests separately:



```bash

pnpm --filter backend test:integration

```



\## Environment Configuration



Configure the required environment variables using the backend `.env.example` file before starting the API or worker.



Do not commit `.env` files or expose credentials.



\*\*Note:\*\* Operational scripts that modify database records or season data should be used carefully. Use dry-run options where available before importing or seeding data.



