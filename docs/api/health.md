# Health check

`apps/backend` exposes a health endpoint for Docker, uptime monitors, and deployment checks. No authentication is required.

## `GET /health`

Runs `SELECT 1` against Postgres to verify database connectivity.

- **URL:** `https://api.mergio.in/health` (`http://localhost:4000/health` locally)
- **Headers:** `Cache-Control: no-store` (sent on both `200` and `503` responses)

### Responses

| Status | Body | When |
| --- | --- | --- |
| `200 OK` | `{"status":"ok","database":"connected"}` | Database query succeeds. |
| `503 Service Unavailable` | `{"status":"error","database":"unreachable"}` | Database query fails. Details are logged server-side and not returned in the response. |

### Example

```sh
curl -i https://api.mergio.in/health
```
