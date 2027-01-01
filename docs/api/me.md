# Contributor `/me` endpoints

Authenticated endpoints for the signed-in contributor's pull requests and points ledger. Both require a Better Auth session cookie (`401 {"error":{"message":"Sign in first."}}` when signed out) and return `Cache-Control: no-store`.

Pagination is validated with `parsePage()` / `MAX_PAGE` (`10000`) from `apps/web/lib/leaderboard.ts`, and page size uses `PAGE_SIZE` (`25`) from `apps/web/lib/contributor.ts`.

## `GET /api/v1/me/score-events`

Returns the signed-in contributor's points ledger entries for the active season, newest `effectiveAt` first (then `createdAt` descending).

### Query parameters

| Param | Description |
| --- | --- |
| `page` | Optional. Whole number from `1` to `10000` (defaults to `1` when omitted or empty). |

### Responses

- **`200 OK`**
  ```json
  {
    "season": { "slug": "winter-2026", "name": "Winter 2026" },
    "entries": [
      {
        "id": "...",
        "kind": "AWARD",
        "ruleKey": "base",
        "points": 25,
        "level": "INTERMEDIATE",
        "description": "...",
        "reason": null,
        "effectiveAt": "2026-12-01T00:00:00.000Z",
        "held": false,
        "createdAt": "2026-12-01T00:00:00.000Z",
        "pullRequest": {
          "id": "...",
          "number": 12,
          "title": "...",
          "url": "https://github.com/owner/repo/pull/12",
          "repo": "owner/repo"
        }
      }
    ],
    "page": 1,
    "pageSize": 25,
    "total": 1,
    "pages": 1
  }
  ```
  - `held` is `true` when `effectiveAt` is in the future (points deferred by the daily cap).
  - `reason` is `{ code, title, text }` or `null`; `pullRequest` is `null` for entries not tied to a PR.
  - When there is no active season: `{ "season": null, "entries": [], "page": 1, "pageSize": 25, "total": 0, "pages": 1 }` (`pageSize` from `PAGE_SIZE`).
- **`400 Bad Request`**: `page must be a whole number from 1 to 10000` (e.g. `page=0`, `page=10001`, `page=1e20`, `page=abc`).
- **`401 Unauthorized`**: `Sign in first.`

## `GET /api/v1/me/pull-requests`

Returns the signed-in contributor's pull requests for the active season, newest GitHub activity first (`githubUpdatedAt` descending, then `number` descending).

### Query parameters

| Param | Description |
| --- | --- |
| `status` | Optional. One of: `open`, `scored`, `awaiting`, `not-eligible`, `invalidated`, `closed`. |
| `level` | Optional. One of: `beginner`, `intermediate`, `advanced`. |
| `project` | Optional. Project slug filter. |
| `page` | Optional. Whole number from `1` to `10000` (defaults to `1` when omitted or empty). |

### Responses

- **`200 OK`**
  ```json
  {
    "season": { "slug": "winter-2026", "name": "Winter 2026" },
    "pullRequests": [
      {
        "id": "...",
        "number": 12,
        "title": "...",
        "url": "https://github.com/owner/repo/pull/12",
        "repo": "owner/repo",
        "project": { "id": "...", "slug": "example", "name": "Example" },
        "state": "MERGED",
        "status": "SCORED",
        "display": { "label": "Merged · scored", "tone": "green" },
        "level": "INTERMEDIATE",
        "levelName": "Intermediate",
        "points": 25,
        "reason": null,
        "notes": [],
        "labelDeadline": null,
        "openedAt": "2026-12-01T00:00:00.000Z",
        "mergedAt": "2026-12-01T01:00:00.000Z",
        "closedAt": null,
        "dispute": null,
        "canDispute": true,
        "disputeUntil": "2026-12-08T01:00:00.000Z"
      }
    ],
    "page": 1,
    "pageSize": 25,
    "total": 1,
    "pages": 1
  }
  ```
  - When there is no active season: `{ "season": null, "pullRequests": [], "page": 1, "pageSize": 25, "total": 0, "pages": 1 }` (`pageSize` from `PAGE_SIZE`).
- **`400 Bad Request`**:
  - Invalid `status`: `status must be one of: open, scored, awaiting, not-eligible, invalidated, closed`
  - Invalid `level`: `level must be one of: beginner, intermediate, advanced`
  - Invalid `page`: `page must be a whole number from 1 to 10000`
- **`401 Unauthorized`**: `Sign in first.`
