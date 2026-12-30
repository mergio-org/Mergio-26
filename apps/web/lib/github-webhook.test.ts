import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { describe, test } from "node:test";
import {
  jobsForWebhook,
  mergeRepoNames,
  recordFailedWebhookDelivery,
  syncWebhookInstallation,
  validWebhookSignature,
  type FailedDeliveryDb,
  type WebhookInstallationDb,
  type WebhookInstallationRow,
} from "./github-webhook";

function makeInstallationDb(seed: WebhookInstallationRow[] = []) {
  const rows = new Map<string, WebhookInstallationRow>(seed.map((row) => [row.githubId, { ...row }]));
  let seq = 1;

  const db: WebhookInstallationDb = {
    webhookInstallation: {
      findUnique: async ({ where }) => {
        const row = rows.get(where.githubId);
        return row ? { ...row, repoFullNames: [...row.repoFullNames] } : null;
      },
      upsert: async ({ where, create, update }) => {
        const existing = rows.get(where.githubId);
        if (existing) {
          const next: WebhookInstallationRow = {
            ...existing,
            ...(update.accountLogin !== undefined ? { accountLogin: update.accountLogin } : {}),
            ...(update.accountType !== undefined ? { accountType: update.accountType } : {}),
            ...(update.repoFullNames !== undefined ? { repoFullNames: [...update.repoFullNames] } : {}),
            ...(update.isActive !== undefined ? { isActive: update.isActive } : {}),
          };
          rows.set(where.githubId, next);
          return { id: next.id };
        }
        const created: WebhookInstallationRow = {
          id: `inst_${seq++}`,
          ...create,
          repoFullNames: [...create.repoFullNames],
        };
        rows.set(where.githubId, created);
        return { id: created.id };
      },
    },
  };

  return { db, rows };
}

describe("validWebhookSignature", () => {
  test("accepts matching HMAC SHA-256 signature and rejects invalid headers", () => {
    const body = JSON.stringify({ action: "created" });
    const secret = "test-secret";
    const sig = `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;

    assert.equal(validWebhookSignature(body, sig, secret), true);
    assert.equal(validWebhookSignature(body, `${sig.slice(0, -1)}0`, secret), false);
    assert.equal(validWebhookSignature(body, null, secret), false);
    assert.equal(validWebhookSignature(body, "sha1=abc", secret), false);
  });
});

describe("mergeRepoNames", () => {
  test("adds, removes case-insensitively, deduplicates, and sorts", () => {
    assert.deepEqual(
      mergeRepoNames(["org/zebra", "org/Alpha"], ["org/beta", "org/alpha"], ["ORG/ZEBRA"]),
      ["org/alpha", "org/beta"],
    );
  });
});

describe("syncWebhookInstallation", () => {
  test("creates installation row on installation.created and tracks repos", async () => {
    const { db, rows } = makeInstallationDb();
    const id = await syncWebhookInstallation(db, "installation", {
      action: "created",
      installation: {
        id: 42,
        account: { login: "mergio-org", type: "Organization" },
        suspended_at: null,
      },
      repositories: [
        { id: 2, full_name: "mergio-org/b" },
        { id: 1, full_name: "mergio-org/a" },
      ],
    });

    assert.equal(id, "inst_1");
    assert.deepEqual(rows.get("42"), {
      id: "inst_1",
      githubId: "42",
      accountLogin: "mergio-org",
      accountType: "Organization",
      repoFullNames: ["mergio-org/a", "mergio-org/b"],
      isActive: true,
    });
  });

  test("marks installation inactive on suspend/deleted and active again on unsuspend", async () => {
    const { db, rows } = makeInstallationDb([
      {
        id: "inst_existing",
        githubId: "42",
        accountLogin: "mergio-org",
        accountType: "Organization",
        repoFullNames: ["mergio-org/a"],
        isActive: true,
      },
    ]);

    await syncWebhookInstallation(db, "installation", {
      action: "suspend",
      installation: { id: 42 },
    });
    assert.equal(rows.get("42")?.isActive, false);
    assert.deepEqual(rows.get("42")?.repoFullNames, ["mergio-org/a"]);

    await syncWebhookInstallation(db, "installation", {
      action: "unsuspend",
      installation: { id: 42, suspended_at: null },
    });
    assert.equal(rows.get("42")?.isActive, true);

    await syncWebhookInstallation(db, "installation", {
      action: "deleted",
      installation: { id: 42 },
    });
    assert.equal(rows.get("42")?.isActive, false);
  });

  test("merges added and removed repositories on installation_repositories", async () => {
    const { db, rows } = makeInstallationDb([
      {
        id: "inst_existing",
        githubId: "42",
        accountLogin: "mergio-org",
        accountType: "Organization",
        repoFullNames: ["mergio-org/a", "mergio-org/old"],
        isActive: true,
      },
    ]);

    const refId = await syncWebhookInstallation(db, "installation_repositories", {
      action: "added",
      installation: { id: 42, account: { login: "mergio-org", type: "Organization" } },
      repositories_added: [{ id: 3, full_name: "mergio-org/new" }],
      repositories_removed: [{ id: 2, full_name: "mergio-org/old" }],
    });

    assert.equal(refId, "inst_existing");
    assert.deepEqual(rows.get("42")?.repoFullNames, ["mergio-org/a", "mergio-org/new"]);
  });

  test("links other events only when installation already exists", async () => {
    const { db, rows } = makeInstallationDb([
      {
        id: "inst_existing",
        githubId: "42",
        accountLogin: "mergio-org",
        accountType: "Organization",
        repoFullNames: ["mergio-org/a"],
        isActive: true,
      },
    ]);

    assert.equal(await syncWebhookInstallation(db, "pull_request", { installation: { id: 42 } }), "inst_existing");
    assert.equal(await syncWebhookInstallation(db, "pull_request", { installation: { id: 999 } }), null);
    assert.equal(rows.size, 1);
  });
});

describe("jobsForWebhook", () => {
  test("maps pull_request and installation_repositories events", () => {
    assert.deepEqual(
      jobsForWebhook("pull_request", { repository: { id: 10 }, pull_request: { number: 7 } }),
      [{ kind: "PULL_REQUEST", payload: { githubRepoId: "10", number: 7 } }],
    );
    assert.deepEqual(
      jobsForWebhook("installation_repositories", {
        action: "added",
        installation: { id: 42 },
        repositories_added: [{ id: 9 }, { id: 3 }],
      }),
      [{ kind: "INSTALLATION", payload: { installationId: "42", action: "added", githubRepoIds: ["3", "9"] } }],
    );
  });
});

describe("recordFailedWebhookDelivery", () => {
  test("records failure metadata with skipDuplicates and swallows persistence errors", async () => {
    const recorded: unknown[] = [];
    const db: FailedDeliveryDb = {
      webhookDelivery: {
        createMany: async (args) => {
          recorded.push(args);
          return { count: 1 };
        },
      },
    };

    await recordFailedWebhookDelivery(db, {
      id: "del-1",
      event: "pull_request",
      payload: { error: "Body is not JSON" },
      status: 400,
      responseBody: "Body is not JSON",
      durationMs: -5,
    });

    assert.equal(recorded.length, 1);
    const call = recorded[0] as { data: Record<string, unknown>; skipDuplicates: boolean };
    assert.equal(call.skipDuplicates, true);
    assert.equal(call.data.success, false);
    assert.equal(call.data.status, 400);
    assert.equal(call.data.durationMs, 0);

    const failingDb: FailedDeliveryDb = {
      webhookDelivery: {
        createMany: async () => {
          throw new Error("DB unavailable");
        },
      },
    };
    const origError = console.error;
    console.error = () => {};
    try {
      await recordFailedWebhookDelivery(failingDb, {
        id: "del-2",
        event: "pull_request",
        payload: {},
        status: 500,
        responseBody: "Boom",
        durationMs: 12,
      });
    } finally {
      console.error = origError;
    }
  });
});
