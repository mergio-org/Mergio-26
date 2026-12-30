import type { Job } from "@/lib/queue";

// The parts of a GitHub webhook payload we read. Same shape as in
// apps/web/lib/github-webhook.ts, which queues these jobs for live deliveries.
export type WebhookPayload = {
  action?: string;
  repository?: { id: number };
  installation?: { id: number };
  pull_request?: { number: number };
  issue?: { number: number; pull_request?: unknown };
  repositories?: { id: number }[];
  repositories_added?: { id: number }[];
  repositories_removed?: { id: number }[];
};

const ids = (list?: { id: number }[]) => (list ?? []).map((repo) => String(repo.id));

export function jobsForWebhook(event: string, payload: WebhookPayload | null): Job[] {
  const repoId = payload?.repository ? String(payload.repository.id) : null;
  switch (event) {
    case "pull_request":
    case "pull_request_review":
      return repoId && payload?.pull_request
        ? [{ kind: "PULL_REQUEST", payload: { githubRepoId: repoId, number: payload.pull_request.number } }]
        : [];
    case "issues":
      return repoId && payload?.issue && !payload.issue.pull_request
        ? [{ kind: "ISSUE", payload: { githubRepoId: repoId, number: payload.issue.number } }]
        : [];
    case "label":
      return repoId && payload?.action !== "created"
        ? [{ kind: "REPO_RESYNC", payload: { githubRepoId: repoId } }]
        : [];
    case "installation":
    case "installation_repositories":
      return payload?.installation && payload?.action
        ? [
            {
              kind: "INSTALLATION",
              payload: {
                installationId: String(payload.installation.id),
                action: payload.action,
                githubRepoIds: [
                  ...ids(payload.repositories),
                  ...ids(payload.repositories_added),
                  ...ids(payload.repositories_removed),
                ].sort(),
              },
            },
          ]
        : [];
    case "repository":
      return repoId && payload?.action
        ? [{ kind: "REPOSITORY", payload: { githubRepoId: repoId, action: payload.action } }]
        : [];
    default:
      return [];
  }
}

export type WebhookActionResult = {
  success: boolean;
  message: string;
};

export type AuditEntry = {
  actorId: string;
  action: string;
  entity: string;
  entityId: string;
  before?: unknown;
  after?: unknown;
  reason?: string;
};

export type WebhookReplayDeps = {
  findDelivery(id: string): Promise<{
    id: string;
    event: string;
    payload: unknown;
    status: number | null;
    success: boolean;
  } | null>;
  enqueue(jobs: Job[]): Promise<void>;
  audit(entry: AuditEntry): Promise<void>;
};

export type WebhookResyncDeps = {
  findInstallation(id: string): Promise<{
    id: string;
    repoFullNames: string[];
    updatedAt: Date;
  } | null>;
  findProjectRepos(
    conditions: { owner: { equals: string; mode: "insensitive" }; name: { equals: string; mode: "insensitive" } }[],
  ): Promise<{ githubRepoId: bigint; owner: string; name: string }[]>;
  enqueue(jobs: Job[]): Promise<void>;
  audit(entry: AuditEntry): Promise<void>;
};

export async function executeReplayDelivery(
  deps: WebhookReplayDeps,
  actorId: string,
  deliveryId: string,
): Promise<WebhookActionResult> {
  const delivery = await deps.findDelivery(deliveryId);
  if (!delivery) {
    return { success: false, message: "Webhook delivery not found." };
  }

  const jobs = jobsForWebhook(delivery.event, delivery.payload as WebhookPayload | null);
  if (jobs.length > 0) {
    await deps.enqueue(jobs);
  }

  await deps.audit({
    actorId,
    action: "REPLAY_WEBHOOK_DELIVERY",
    entity: "WebhookDelivery",
    entityId: delivery.id,
    before: { deliveryId: delivery.id, event: delivery.event, status: delivery.status, success: delivery.success },
    after: { queuedJobs: jobs.length, jobKinds: jobs.map((job) => job.kind) },
    reason: `Manual replay triggered for ${delivery.event}`,
  });

  return { success: true, message: `Delivery replayed: ${jobs.length} job(s) queued for worker.` };
}

export async function executeResyncRepo(
  deps: WebhookResyncDeps,
  actorId: string,
  installationId: string,
  repoFullName?: string,
): Promise<WebhookActionResult> {
  const installation = await deps.findInstallation(installationId);
  if (!installation) {
    return { success: false, message: "Webhook installation not found." };
  }

  const allowedRepos = repoFullName ? [repoFullName] : installation.repoFullNames;
  if (allowedRepos.length === 0) {
    return { success: true, message: "No repositories associated with this installation to resync." };
  }

  const targetRepo = repoFullName || (allowedRepos.length === 1 ? allowedRepos[0] : `${allowedRepos.length} repos`);
  const repoConditions = allowedRepos
    .map((full) => {
      const parts = full.split("/");
      if (parts.length !== 2) return null;
      return {
        owner: { equals: parts[0]!, mode: "insensitive" as const },
        name: { equals: parts[1]!, mode: "insensitive" as const },
      };
    })
    .filter(
      (c): c is { owner: { equals: string; mode: "insensitive" }; name: { equals: string; mode: "insensitive" } } =>
        c !== null,
    );

  const repos = repoConditions.length > 0 ? await deps.findProjectRepos(repoConditions) : [];
  if (repos.length > 0) {
    await deps.enqueue(
      repos.map((repo) => ({
        kind: "REPO_RESYNC" as const,
        payload: { githubRepoId: repo.githubRepoId.toString() },
      })),
    );
  }

  await deps.audit({
    actorId,
    action: "RESYNC_REPO",
    entity: "WebhookInstallation",
    entityId: installation.id,
    before: { lastSync: installation.updatedAt },
    after: { resyncedRepo: targetRepo || "all", queuedRepos: repos.length, timestamp: new Date().toISOString() },
    reason: `Resync requested by admin for ${targetRepo || "all repos"}`,
  });

  return { success: true, message: `Resync queued ${repos.length} repo(s) for worker.` };
}
