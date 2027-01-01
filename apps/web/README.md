# Mergio Web (`apps/web`)

The Next.js 16 participant portal for **Mergio** (landing page, GitHub sign-in, dashboards, project submissions, leaderboards, notifications, ID cards, and organizer admin views).

For program details and community links, see the [root README](../../README.md). For full-monorepo contributor conventions, see [CONTRIBUTING.md](../../CONTRIBUTING.md).

## Prerequisites

- [Node.js](https://nodejs.org/) 24 or newer
- [pnpm](https://pnpm.io/) `12.6.0`
- [Docker](https://docs.docker.com/get-docker/) with Docker Compose (for local PostgreSQL and Redis)

## Getting Started

1. **Install dependencies** (from the repository root):

   ```sh
   pnpm install
   ```

2. **Start local PostgreSQL and Redis** (from the repository root, using [`docker-compose.yml`](../../docker-compose.yml)):

   ```sh
   docker compose up -d
   ```

   This starts PostgreSQL on port `5433` and Redis on port `6380`.

3. **Set up the database package** (from the repository root):

   ```sh
   cp packages/db/.env.example packages/db/.env
   pnpm db:generate
   pnpm db:migrate
   ```

4. **Configure `apps/web` environment variables** (inside `apps/web/`):

   ```sh
   cp .env.example .env
   ```

   Update `.env` with:
   - `DATABASE_URL` — Must match `packages/db/.env` (default local value: `postgresql://postgres:postgres@localhost:5433/mergio?schema=public`).
   - `BETTER_AUTH_URL` — `"http://localhost:3001"` for local development.
   - `BETTER_AUTH_SECRET` — Generate a 32-byte base64 secret with `openssl rand -base64 32` (use the same secret in `apps/super-admin/.env` if running both apps locally).
   - `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` — Create a GitHub OAuth App under **GitHub > Settings > Developer settings > OAuth Apps** with callback URL `http://localhost:3001/api/auth/callback/github`.

   See [`.env.example`](./.env.example) for optional settings (`ADMIN_GITHUB_LOGINS`, `SUPER_ADMIN_GITHUB_LOGINS`, `REDIS_URL` / Upstash Redis, `AUTH_COOKIE_DOMAIN`, Resend email settings, `GITHUB_APP_SLUG`, and `GITHUB_WEBHOOK_SECRET`).

5. **Run the development server** (from the repository root):

   ```sh
   pnpm dev --filter web
   ```

   (Or run `pnpm dev` directly inside `apps/web/`.)

   Open [http://localhost:3001](http://localhost:3001) in your browser.

## Project Structure

This app uses the Next.js App Router directly under `app/` (there is no `src/` directory):

- `app/` — Pages, layouts, and API route handlers:
  - `app/page.tsx` — Public landing page (`/`)
  - `app/(auth)/` — Sign-in and registration (`/login`, `/register`)
  - `app/(app)/` — Signed-in app shell with dashboard and profile (`/dashboard`, `/dashboard/prs`, `/dashboard/prs/[id]/dispute`, `/dashboard/points`, `/dashboard/mentor`, `/dashboard/mentor/flag/[id]`, `/dashboard/projects/[slug]`, `/profile`)
  - `app/projects/` — Project directory, submission, and management (`/projects`, `/projects/new`, `/projects/[slug]`, `/projects/[slug]/manage`)
  - `app/leaderboard/` — Participant and college leaderboards (`/leaderboard`, `/leaderboard/users/[login]`, `/leaderboard/colleges/[slug]`)
  - `app/announcements/` and `app/notifications/` — Program announcements (`/announcements`) and user notifications (`/notifications`)
  - `app/id/[login]/`, `app/team/`, `app/card-photo/`, `app/invite/[token]/`, `app/unsubscribe/` — Personal and organizing team ID cards, photo editor, invite links, and email unsubscribe pages
  - `app/admin/` — Organizer moderation pages (`/admin`, `/admin/projects`, `/admin/mentors`, `/admin/users`)
  - `app/api/auth/[...all]/route.ts` — Better Auth handler (`/api/auth/*`, including `/api/auth/callback/github`)
  - `app/api/v1/` — JSON and card API route handlers (`/api/v1/*`):
    - `auth/` — GitHub OAuth start and logout (`github`, `logout`)
    - `me/` — Current user profile, pull requests, score events, stats, followed projects, and notification preferences
    - `projects/` — Project CRUD, submission, follow, GitHub App install status, repositories, and mentors
    - `leaderboards/` — Public and personal leaderboard endpoints
    - `announcements/`, `notifications/` — Announcements feed and user notification endpoints
    - `colleges/`, `disputes/`, `flags/`, `mentor/queue/` — College lookup, PR disputes, flags, and mentor queue
    - `id-cards/[login]/`, `team-cards/[login]/` — Generated ID card endpoints
    - `email/unsubscribe/`, `unsubscribe/` — Email unsubscribe endpoints
    - `webhooks/github/` — GitHub App webhook receiver
    - `admin/` — Organizer/super-admin moderation, participant review, leaderboard actions, and user management
- `components/` — App-specific React UI components (`landing/`, `projects/`, `leaderboard/`, `dashboard/`, `notifications/`, `colleges/`, `site/`)
- `lib/` — Server helpers, Better Auth config (`lib/auth.ts`), data-access/RBAC guards (`lib/dal.ts`, `lib/rbac.ts`), domain services, and unit/integration tests (`*.test.ts`, `*.integration.ts`)
- `proxy.ts` — Request proxy running on almost all page and API routes (excluding `_next/static`, `_next/image`, `favicon.ico`, and static assets); deduplicates stale Better Auth cookies when `AUTH_COOKIE_DOMAIN` is set and performs an optimistic session-cookie redirect for protected routes (`/dashboard`, `/notifications`, `/profile`, `/projects/new`, `/projects/:slug/manage`, `/admin`, `/team/join`, `/card-photo`)
- `public/` — Static assets

## Commands

Run from the repository root:

| Command                              | Description                                                      |
| ------------------------------------ | ---------------------------------------------------------------- |
| `pnpm dev --filter web`              | Start the web app dev server on port `3001`                      |
| `pnpm --filter web lint`             | Run ESLint with `--max-warnings 0`                               |
| `pnpm --filter web check-types`      | Run `next typegen && tsc --noEmit`                               |
| `pnpm --filter web test`             | Run web unit tests in `lib/*.test.ts`                            |
| `pnpm --filter web test:integration` | Run integration tests in `lib/*.integration.ts` (needs Postgres) |
| `pnpm --filter web build`            | Build the production Next.js bundle                              |
| `pnpm test`                          | Run unit tests across the workspace                              |
| `pnpm lint check-types`              | Run lint and type checks across the workspace                    |
