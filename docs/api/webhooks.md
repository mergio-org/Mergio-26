# GitHub Webhooks API

## `POST /api/v1/webhooks/github`

Receives webhooks from the Mergio GitHub App (`apps/web/app/api/v1/webhooks/github/route.ts`).

### Authentication & Headers
- `x-hub-signature-256` (required): HMAC SHA-256 signature of the raw request body using `GITHUB_WEBHOOK_SECRET`.
- `x-github-event` (required): GitHub event name (`ping`, `pull_request`, `pull_request_review`, `issues`, `label`, `installation`, `installation_repositories`, `repository`).
- `x-github-delivery` (required): Unique delivery ID (used as `WebhookDelivery.id` for idempotency).

### Persistence & Worker Behavior
- Records each processed delivery in `WebhookDelivery` with its real HTTP `status`, `success`, `responseBody`, `durationMs`, `deliveredAt`, and `installationRefId` (when linked to a `WebhookInstallation`).
- Duplicate `x-github-delivery` IDs are ignored (`skipDuplicates: true`) and enqueue no duplicate `SyncJob` rows.
- `installation` events upsert `WebhookInstallation` (`accountLogin`, `accountType`, `repoFullNames`, `isActive`).
  - `created`, `unsuspend`, `new_permissions_accepted` mark `isActive: true` (unless `installation.suspended_at` is set).
  - `suspend`, `deleted` mark `isActive: false` while retaining history.
- `installation_repositories` events merge `repositories_added` and `repositories_removed` into `WebhookInstallation.repoFullNames`.
- Other events link `WebhookDelivery.installationRefId` when the corresponding `WebhookInstallation` row already exists.
- Signature-verified failures (malformed JSON -> `400`, internal processing error -> `500`) are recorded in `WebhookDelivery` with `success: false` so they surface in the Organizer Console (`/webhooks`). Unauthenticated (`401`) requests are not stored.

### Responses
| Status | Meaning |
|---|---|
| `202` | Accepted; delivery persisted and matching `SyncJob` rows queued (or duplicate ignored). |
| `204` | `ping` event acknowledged. |
| `400` | Missing required GitHub headers or invalid JSON body. |
| `401` | Missing or invalid `x-hub-signature-256`. |
| `500` | Unexpected error while persisting delivery or queueing jobs. |
| `503` | `GITHUB_WEBHOOK_SECRET` is not configured. |

### Organizer Console Manual Actions (`apps/super-admin`)
- `replayDelivery` and `resyncRepo` (`apps/super-admin/app/webhooks/actions.ts`) do **not** insert synthetic `WebhookDelivery` rows.
- Both actions validate that the referenced `WebhookDelivery` / `WebhookInstallation` exists before enqueueing `SyncJob` rows, and record the operation in `AuditLog` (`REPLAY_WEBHOOK_DELIVERY` / `RESYNC_REPO`).
