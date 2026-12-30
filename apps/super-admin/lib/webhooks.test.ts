import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { Job } from "@/lib/queue";
import { executeReplayDelivery, executeResyncRepo, type AuditEntry } from "./webhooks";

describe("executeReplayDelivery", () => {
  test("returns failure without enqueueing or auditing when delivery does not exist", async () => {
    const queued: Job[][] = [];
    const audits: AuditEntry[] = [];

    const result = await executeReplayDelivery(
      {
        findDelivery: async () => null,
        enqueue: async (jobs) => {
          queued.push(jobs);
        },
        audit: async (entry) => {
          audits.push(entry);
        },
      },
      "admin_1",
      "missing_delivery",
    );

    assert.equal(result.success, false);
    assert.equal(queued.length, 0);
    assert.equal(audits.length, 0);
  });

  test("enqueues worker jobs and writes AuditLog entry without creating fake deliveries", async () => {
    const queued: Job[][] = [];
    const audits: AuditEntry[] = [];

    const result = await executeReplayDelivery(
      {
        findDelivery: async () => ({
          id: "del_123",
          event: "pull_request",
          payload: { repository: { id: 99 }, pull_request: { number: 12 } },
          status: 500,
          success: false,
        }),
        enqueue: async (jobs) => {
          queued.push(jobs);
        },
        audit: async (entry) => {
          audits.push(entry);
        },
      },
      "admin_1",
      "del_123",
    );

    assert.equal(result.success, true);
    assert.deepEqual(queued, [[{ kind: "PULL_REQUEST", payload: { githubRepoId: "99", number: 12 } }]]);
    assert.equal(audits.length, 1);
    assert.equal(audits[0]?.action, "REPLAY_WEBHOOK_DELIVERY");
    assert.equal(audits[0]?.entity, "WebhookDelivery");
    assert.equal(audits[0]?.entityId, "del_123");
    assert.deepEqual(audits[0]?.before, {
      deliveryId: "del_123",
      event: "pull_request",
      status: 500,
      success: false,
    });
    assert.deepEqual(audits[0]?.after, { queuedJobs: 1, jobKinds: ["PULL_REQUEST"] });
  });
});

describe("executeResyncRepo", () => {
  test("fails before queueing or auditing when installation does not exist", async () => {
    let repoLookups = 0;
    const queued: Job[][] = [];
    const audits: AuditEntry[] = [];

    const result = await executeResyncRepo(
      {
        findInstallation: async () => null,
        findProjectRepos: async () => {
          repoLookups += 1;
          return [{ githubRepoId: 1n, owner: "org", name: "repo" }];
        },
        enqueue: async (jobs) => {
          queued.push(jobs);
        },
        audit: async (entry) => {
          audits.push(entry);
        },
      },
      "admin_1",
      "missing_inst",
      "org/repo",
    );

    assert.equal(result.success, false);
    assert.equal(result.message, "Webhook installation not found.");
    assert.equal(repoLookups, 0);
    assert.equal(queued.length, 0);
    assert.equal(audits.length, 0);
  });

  test("queues REPO_RESYNC jobs and records AuditLog when installation exists", async () => {
    const queued: Job[][] = [];
    const audits: AuditEntry[] = [];
    const updatedAt = new Date("2026-12-01T00:00:00.000Z");

    const result = await executeResyncRepo(
      {
        findInstallation: async () => ({
          id: "inst_1",
          repoFullNames: ["org/alpha"],
          updatedAt,
        }),
        findProjectRepos: async () => [{ githubRepoId: 77n, owner: "org", name: "alpha" }],
        enqueue: async (jobs) => {
          queued.push(jobs);
        },
        audit: async (entry) => {
          audits.push(entry);
        },
      },
      "admin_1",
      "inst_1",
    );

    assert.equal(result.success, true);
    assert.deepEqual(queued, [[{ kind: "REPO_RESYNC", payload: { githubRepoId: "77" } }]]);
    assert.equal(audits.length, 1);
    assert.equal(audits[0]?.action, "RESYNC_REPO");
    assert.equal(audits[0]?.entity, "WebhookInstallation");
    assert.equal(audits[0]?.entityId, "inst_1");
    assert.deepEqual(audits[0]?.before, { lastSync: updatedAt });
  });
});
