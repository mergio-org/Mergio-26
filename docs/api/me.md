# Contributor "me" API

Three read-only endpoints for the signed-in contributor. All three need the Better Auth session
cookie; without it they answer 401:

```json
{ "error": { "message": "Sign in first." } }
```

Errors use the same envelope everywhere: `{"error":{"message":"…"}}`. Big integers are sent as
strings.

## `GET /api/v1/me/pull-requests`

The user's pull requests this season, newest activity first. 25 a page.

| Parameter | In | Notes |
| --- | --- | --- |
| `status` | query | `open`, `scored`, `awaiting`, `not-eligible`, `invalidated` or `closed`. |
| `level` | query | `beginner`, `intermediate` or `advanced`. |
| `project` | query | Project slug, for example `mergio`. |
| `page` | query | Positive whole number. Default 1. |

Response, 200. When no season is active, `season` is `null` and the list is empty:

```json
{
  "season": { "slug": "2026", "name": "Mergio 2026" },
  "pullRequests": [
    {
      "id": "pr_...",
      "number": 42,
      "title": "fix: keep the hyphen",
      "url": "https://github.com/org/repo/pull/42",
      "repo": "org/repo",
      "project": { "id": "proj_...", "slug": "mergio", "name": "Mergio" },
      "state": "MERGED",
      "status": "SCORED",
      "display": "Scored",
      "level": "BEGINNER",
      "levelName": "Beginner",
      "points": 10,
      "reason": null,
      "notes": null,
      "labelDeadline": "2026-12-02T00:00:00.000Z",
      "openedAt": "2026-11-30T10:00:00.000Z",
      "mergedAt": "2026-12-01T10:00:00.000Z",
      "closedAt": null,
      "dispute": null,
      "canDispute": true,
      "disputeUntil": "2026-12-08T10:00:00.000Z"
    }
  ],
  "page": 1,
  "pageSize": 25,
  "total": 1,
  "pages": 1
}
```

- `reason` is `{ "code", "title", "text" }` when points were refused or cut, else `null`.
- `dispute` is `{ "id", "status", "createdAt" }` for the user's latest dispute on that PR, else
  `null`. `canDispute` says whether a new dispute is open, and `disputeUntil` is when that window
  closes (`null` when it never opened).
- `labelDeadline` is when the required label must be added; `notes` are the scorer's notes.

| Status | Body | When |
| --- | --- | --- |
| 400 | `{"error":{"message":"status must be one of: open, scored, awaiting, not-eligible, invalidated, closed"}}` | Unknown `status`. |
| 400 | `{"error":{"message":"level must be one of: beginner, intermediate, advanced"}}` | Unknown `level`. |
| 400 | `{"error":{"message":"page must be a positive integer"}}` | `page` is not a positive whole number. |

## `GET /api/v1/me/score-events`

The user's points ledger this season, newest first. 25 a page.

| Parameter | In | Notes |
| --- | --- | --- |
| `page` | query | Positive whole number. Default 1. |

```json
{
  "season": { "slug": "2026", "name": "Mergio 2026" },
  "entries": [
    {
      "id": "evt_...",
      "kind": "AWARD",
      "ruleKey": "pr.merged.beginner",
      "points": 10,
      "level": "BEGINNER",
      "description": "Merged pull request",
      "reason": null,
      "effectiveAt": "2026-12-02T00:00:00.000Z",
      "held": false,
      "createdAt": "2026-12-01T10:00:00.000Z",
      "pullRequest": {
        "id": "pr_...",
        "number": 42,
        "title": "fix: keep the hyphen",
        "url": "https://github.com/org/repo/pull/42",
        "repo": "org/repo"
      }
    }
  ],
  "page": 1,
  "pageSize": 25,
  "total": 1,
  "pages": 1
}
```

`held` is true when the daily points cap pushed the entry to a later day: it is already written,
but counts from `effectiveAt`. `pullRequest` is `null` for entries not tied to a PR. A negative
`points` value is a reversal.

| Status | Body | When |
| --- | --- | --- |
| 400 | `{"error":{"message":"page must be a positive integer"}}` | `page` is not a positive whole number. |

## `GET /api/v1/me/stats`

Points, ranks, PR counts and badge progress for the season.

```json
{
  "season": { "slug": "2026", "name": "Mergio 2026" },
  "contributor": true,
  "stats": {
    "season": { "slug": "2026", "name": "Mergio 2026" },
    "points": 640,
    "heldPoints": 0,
    "rank": 121,
    "rankedContributors": 173,
    "weeklyPoints": 40,
    "weeklyRank": 33,
    "weekStart": "2026-12-07T00:00:00.000Z",
    "leaderboardPhase": "live",
    "pullRequests": { "scored": 11, "advanced": 2, "open": 1, "awaitingLabel": 0, "notEligible": 0, "invalidated": 0 },
    "badges": [
      { "key": "first-merge", "name": "First Merge", "description": "Your first scored pull request.", "earnedAt": "2026-12-01T10:00:00.000Z" }
    ],
    "nextBadge": { "key": "prs-5", "name": "5 PRs", "description": "Five scored pull requests.", "current": 3, "target": 5 },
    "totalBadges": 10
  }
}
```

`heldPoints` are points written but held by the daily cap. `rank` and `weeklyRank` are `null` when
the user is not ranked. `nextBadge` is `null` when every badge is earned. When no season is active
the response is `{"season":null,"contributor":false,"stats":null}`.

Status: **401** without a session. There is no other error case.

Code: `apps/web/app/api/v1/me/*/route.ts`, `apps/web/lib/contributor.ts`.
