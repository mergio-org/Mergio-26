import { createHmac, timingSafeEqual } from "node:crypto";
import type { Prisma } from "@repo/db";
import type { Job } from "@repo/scoring/server";

export type WebhookRepoRef = {
  id: number;
  full_name?: string;
};

export type WebhookPayload = {
  action?: string;
  repository?: { id: number; full_name?: string };
  installation?: {
    id: number;
    account?: { login?: string; type?: string };
    suspended_at?: string | null;
  };
  pull_request?: { number: number };
  issue?: { number: number; pull_request?: unknown };
  repositories?: WebhookRepoRef[];
  repositories_added?: WebhookRepoRef[];
  repositories_removed?: WebhookRepoRef[];
};

export type WebhookInstallationRow = {
  id: string;
  githubId: string;
  accountLogin: string;
  accountType: string;
  repoFullNames: string[];
  isActive: boolean;
};

export type WebhookInstallationDb = {
  webhookInstallation: {
    findUnique(args: { where: { githubId: string } }): Promise<WebhookInstallationRow | null>;
    upsert(args: {
      where: { githubId: string };
      create: {
        githubId: string;
        accountLogin: string;
        accountType: string;
        repoFullNames: string[];
        isActive: boolean;
      };
      update: {
        accountLogin?: string;
        accountType?: string;
        repoFullNames?: string[];
        isActive?: boolean;
      };
      select: { id: true };
    }): Promise<{ id: string }>;
  };
};

export type FailedDeliveryDb = {
  webhookDelivery: {
    createMany(args: {
      data: {
        id: string;
        event: string;
        action: string | null;
        githubRepoId: bigint | null;
        installationId: bigint | null;
        payload: Prisma.InputJsonValue;
        status: number;
        success: boolean;
        responseBody: string;
        durationMs: number;
        deliveredAt: Date;
      };
      skipDuplicates: true;
    }): Promise<{ count: number }>;
  };
};

export function validWebhookSignature(body: string, header: string | null, secret: string): boolean {
  if (!header?.startsWith("sha256=")) return false;
  const expected = Buffer.from(`sha256=${createHmac("sha256", secret).update(body).digest("hex")}`);
  const received = Buffer.from(header);
  return expected.length === received.length && timingSafeEqual(expected, received);
}

const repoIds = (list?: { id: number }[]) => (list ?? []).map((repo) => String(repo.id));

const repoFullNamesOf = (list?: WebhookRepoRef[]) =>
  (list ?? []).map((repo) => repo.full_name?.trim()).filter((name): name is string => Boolean(name));

/** Merges repo additions/removals into a sorted, deduplicated full-name list. */
export function mergeRepoNames(current: string[], added: string[], removed: string[]): string[] {
  const removedSet = new Set(removed.map((name) => name.toLowerCase()));
  const next = new Map<string, string>();
  for (const name of current) {
    const key = name.toLowerCase();
    if (!removedSet.has(key)) next.set(key, name);
  }
  for (const name of added) {
    next.set(name.toLowerCase(), name);
  }
  return [...next.values()].sort((a, b) => a.localeCompare(b));
}

/** The worker jobs a webhook delivery calls for. Unused events queue nothing. */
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
      // A renamed or deleted label changes every PR and issue that had it.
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
                  ...repoIds(payload.repositories),
                  ...repoIds(payload.repositories_added),
                  ...repoIds(payload.repositories_removed),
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

/**
 * Syncs `WebhookInstallation` from GitHub `installation` and `installation_repositories` events,
 * or resolves an existing installation id for other events. Returns the internal `WebhookInstallation.id`
 * for linking `WebhookDelivery.installationRefId`.
 */
export async function syncWebhookInstallation(
  db: WebhookInstallationDb,
  event: string,
  payload: WebhookPayload,
): Promise<string | null> {
  const installation = payload.installation;
  if (!installation) return null;

  const githubId = String(installation.id);
  const existing = await db.webhookInstallation.findUnique({ where: { githubId } });

  if (event !== "installation" && event !== "installation_repositories") {
    return existing?.id ?? null;
  }

  const accountLogin = installation.account?.login?.trim() || existing?.accountLogin || githubId;
  const accountType = installation.account?.type?.trim() || existing?.accountType || "Organization";

  if (event === "installation") {
    let isActive = existing?.isActive ?? true;
    if (payload.action === "deleted" || payload.action === "suspend") {
      isActive = false;
    } else if (
      payload.action === "created" ||
      payload.action === "unsuspend" ||
      payload.action === "new_permissions_accepted"
    ) {
      isActive = !installation.suspended_at;
    }

    const repoFullNames = Array.isArray(payload.repositories)
      ? mergeRepoNames([], repoFullNamesOf(payload.repositories), [])
      : (existing?.repoFullNames ?? []);

    const record = await db.webhookInstallation.upsert({
      where: { githubId },
      create: { githubId, accountLogin, accountType, repoFullNames, isActive },
      update: {
        ...(installation.account?.login ? { accountLogin } : {}),
        ...(installation.account?.type ? { accountType } : {}),
        ...(Array.isArray(payload.repositories) ? { repoFullNames } : {}),
        isActive,
      },
      select: { id: true },
    });
    return record.id;
  }

  const repoFullNames = mergeRepoNames(
    existing?.repoFullNames ?? [],
    repoFullNamesOf(payload.repositories_added),
    repoFullNamesOf(payload.repositories_removed),
  );
  const isActive = existing?.isActive ?? !installation.suspended_at;

  const record = await db.webhookInstallation.upsert({
    where: { githubId },
    create: { githubId, accountLogin, accountType, repoFullNames, isActive },
    update: {
      ...(installation.account?.login ? { accountLogin } : {}),
      ...(installation.account?.type ? { accountType } : {}),
      repoFullNames,
    },
    select: { id: true },
  });
  return record.id;
}

/**
 * Best-effort persistence of a signature-verified failed delivery (malformed JSON or server error)
 * so failures show up in the admin webhook monitor without masking the HTTP error response.
 */
export async function recordFailedWebhookDelivery(
  db: FailedDeliveryDb,
  args: {
    id: string;
    event: string;
    action?: string | null;
    githubRepoId?: bigint | null;
    installationId?: bigint | null;
    payload: Prisma.InputJsonValue;
    status: number;
    responseBody: string;
    durationMs: number;
    deliveredAt?: Date;
  },
): Promise<void> {
  try {
    await db.webhookDelivery.createMany({
      data: {
        id: args.id,
        event: args.event,
        action: args.action ?? null,
        githubRepoId: args.githubRepoId ?? null,
        installationId: args.installationId ?? null,
        payload: args.payload,
        status: args.status,
        success: false,
        responseBody: args.responseBody.slice(0, 1000),
        durationMs: Math.max(0, args.durationMs),
        deliveredAt: args.deliveredAt ?? new Date(),
      },
      skipDuplicates: true,
    });
  } catch (error) {
    console.error("Failed to record failed webhook delivery", error);
  }
}
