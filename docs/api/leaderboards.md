# Leaderboards API

Two read-only endpoints for the public boards. `{board}` is one of:

| `{board}` | Shows |
| --- | --- |
| `overall` | Everyone ranked this season, by points. |
| `weekly` | Everyone ranked this IST week. While the season is frozen or final, the snapshot's week. |
| `mentors` | Mentors, ranked the same way. |
| `colleges` | Colleges, one row each. |
| `project:<slug>` | Contributors on one approved project. |
| `college:<slug>` | Contributors from one college. |

An unknown board, project or college is a 404.

## `GET /api/v1/leaderboards/{board}`

Public. A signed-in session is optional.

| Parameter | In | Notes |
| --- | --- | --- |
| `board` | path | One of the values above. Required. |
| `page` | query | Whole number, 1 to 10,000. Default 1. Each page has 50 rows. |
| `q` | query | Name or GitHub login, case-insensitive. Cut to 80 characters; a leading `@` is ignored. |
| `college` | query | College slug, cut to 80 characters. |
| `state` | query | Exact state or union-territory name, for example `Kerala`. |
| `gradYear` | query | Graduation year, 2000 to 2100. Any other value is ignored. |

The filters apply to people boards (`overall`, `weekly`, `mentors`, `project:*`, `college:*`). On
`colleges`, `q` and `state` filter the colleges themselves.

Response, 200:

```json
{
  "season": { "slug": "2026", "name": "Mergio 2026" },
  "board": "overall",
  "subject": null,
  "phase": "live",
  "phaseSince": null,
  "page": 1,
  "pageSize": 50,
  "pages": 4,
  "total": 173,
  "boardTotal": 173,
  "rows": [
    {
      "rank": 1,
      "change": 0,
      "id": "usr_...",
      "points": 640,
      "pullRequests": { "advanced": 2, "intermediate": 5, "beginner": 4 },
      "reachedAt": "2026-12-08T11:20:00.000Z",
      "user": {
        "name": "Ada",
        "login": "ada",
        "avatarUrl": "https://avatars.githubusercontent.com/u/1?v=4",
        "college": { "name": "IIT Madras", "slug": "iit-madras", "state": "Tamil Nadu" },
        "graduationYear": 2027,
        "badges": ["first-merge"]
      }
    }
  ]
}
```

- `subject` is `{ "id", "slug", "name", "state"? }` for `project:<slug>` and `college:<slug>`, and
  `null` for the other boards.
- `phase` is `live`, `frozen` or `final`. While it is not `live`, ranks and points come from the
  season snapshot, and `phaseSince` is the time it was taken; `phaseSince` is `null` while live.
- `total` is the number of rows that match the filters and is what `pages` is built from.
  `boardTotal` is the size of the whole board before filters; the two are equal when no filter is set.
- `change` is the rank movement since 00:00 IST today (positive means moved up). It is `null`
  when the movement is unknown or the row is new.
- A row has `user` on people boards and `college` (`name`, `slug`, `state`, `city`) on the
  colleges board.

Headers:

| Header | Value |
| --- | --- |
| `Content-Type` | `application/json; charset=utf-8` |
| `Cache-Control` | Anonymous: `public, s-maxage=15, stale-while-revalidate=30`. Signed in: `private, no-store`. |
| `X-Leaderboard-Source` | Which read served the rows (`redis` or `postgres`). |

Errors:

| Status | Body | When |
| --- | --- | --- |
| 400 | `{"error":{"message":"page must be a whole number from 1 to 10000"}}` | A `page` that is not a whole number from 1 to 10,000. |
| 404 | `{"error":{"message":"There is no active season."}}` | No season is active. |
| 404 | `{"error":{"message":"No such leaderboard."}}` | Unknown board, project or college. |

## `GET /api/v1/leaderboards/{board}/me`

The signed-in user's own row on a board, and the page it is on. On `colleges`, the row is the
user's college. Requires a session.

| Parameter | In | Notes |
| --- | --- | --- |
| `board` | path | Same values as above. Required. |

Response, 200:

```json
{
  "board": "overall",
  "phase": "live",
  "pageSize": 50,
  "total": 173,
  "page": 3,
  "row": {
    "rank": 121,
    "change": 2,
    "id": "usr_...",
    "points": 90,
    "pullRequests": { "advanced": 0, "intermediate": 1, "beginner": 2 },
    "reachedAt": "2026-12-01T09:00:00.000Z",
    "user": { "name": "Ada", "login": "ada", "avatarUrl": "…", "college": null, "graduationYear": 2027, "badges": [] }
  }
}
```

`row` is `null` and `page` is `null` when the user is not ranked on that board. `total` is 0 then.
The row has the same shape as in the list response.

| Status | Body | When |
| --- | --- | --- |
| 401 | `{"error":{"message":"Sign in first."}}` | No session. |
| 404 | `{"error":{"message":"There is no active season."}}` | No season is active. |
| 404 | `{"error":{"message":"No such leaderboard."}}` | Unknown board, project or college. |

Code: [`apps/web/app/api/v1/leaderboards/[board]/route.ts`](../../apps/web/app/api/v1/leaderboards/[board]/route.ts)
and [`me/route.ts`](../../apps/web/app/api/v1/leaderboards/[board]/me/route.ts). Board rows and
filters: `apps/web/lib/leaderboard.ts`.
