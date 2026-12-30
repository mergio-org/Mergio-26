import { prisma, type Prisma } from "@repo/db";
import { enqueueJobs } from "@repo/scoring/server";
import {
  jobsForWebhook,
  recordFailedWebhookDelivery,
  syncWebhookInstallation,
  validWebhookSignature,
  type WebhookPayload,
} from "@/lib/github-webhook";

// POST /api/v1/webhooks/github — the Mergio GitHub App's webhook (F-06).
// Verifies the signature, records the delivery (its id is the key, so redeliveries are no-ops),
// keeps WebhookInstallation in sync, queues worker jobs and answers 202.

export async function POST(request: Request) {
  const startedAt = Date.now();
  const secret = process.env.GITHUB_WEBHOOK_SECRET;
  if (!secret) {
    console.error("GITHUB_WEBHOOK_SECRET is not set; rejecting GitHub webhooks.");
    return new Response("Webhook secret not configured", { status: 503 });
  }

  const body = await request.text();
  if (!validWebhookSignature(body, request.headers.get("x-hub-signature-256"), secret)) {
    return new Response("Invalid signature", { status: 401 });
  }

  const event = request.headers.get("x-github-event") ?? "";
  const deliveryId = request.headers.get("x-github-delivery") ?? "";
  if (!event || !deliveryId) return new Response("Missing GitHub headers", { status: 400 });
  if (event === "ping") return new Response(null, { status: 204 });

  let payload: WebhookPayload;
  try {
    payload = JSON.parse(body) as WebhookPayload;
  } catch {
    // Signature verified, so safe to record this failed delivery for the webhook monitor.
    await recordFailedWebhookDelivery(prisma, {
      id: deliveryId,
      event,
      payload: { error: "Body is not JSON" },
      status: 400,
      responseBody: "Body is not JSON",
      durationMs: Date.now() - startedAt,
    });
    return new Response("Body is not JSON", { status: 400 });
  }

  const githubRepoId = payload.repository ? BigInt(payload.repository.id) : null;
  const installationId = payload.installation ? BigInt(payload.installation.id) : null;
  const jobs = jobsForWebhook(event, payload);
  const responseBody =
    jobs.length === 0 ? "Accepted (no jobs queued)" : `Accepted (${jobs.length} job(s) queued)`;

  try {
    await prisma.$transaction(async (tx) => {
      const deliveredAt = new Date();
      const inserted = await tx.webhookDelivery.createMany({
        data: {
          id: deliveryId,
          event,
          action: payload.action ?? null,
          githubRepoId,
          installationId,
          payload: payload as Prisma.InputJsonValue,
          status: 202,
          success: true,
          responseBody,
          durationMs: Date.now() - startedAt,
          deliveredAt,
        },
        skipDuplicates: true,
      });
      // A redelivery of something already recorded queues nothing new.
      if (inserted.count === 0) return;

      const installationRefId = await syncWebhookInstallation(tx, event, payload);
      if (installationRefId) {
        await tx.webhookDelivery.update({
          where: { id: deliveryId },
          data: { installationRefId },
        });
      }
      await enqueueJobs(jobs, { client: tx });
    });
  } catch (error) {
    console.error(`Failed to process GitHub webhook ${event} (${deliveryId})`, error);
    await recordFailedWebhookDelivery(prisma, {
      id: deliveryId,
      event,
      action: payload.action ?? null,
      githubRepoId,
      installationId,
      payload: payload as Prisma.InputJsonValue,
      status: 500,
      responseBody: error instanceof Error ? error.message : "Webhook processing failed",
      durationMs: Date.now() - startedAt,
    });
    return new Response("Webhook processing failed", { status: 500 });
  }

  return new Response(null, { status: 202 });
}
