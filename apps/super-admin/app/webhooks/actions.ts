"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@repo/db";
import { enqueueJobs } from "@/lib/queue";
import { requireAdmin } from "@/lib/dal";
import { writeAuditLog } from "@/lib/audit";
import { executeReplayDelivery, executeResyncRepo } from "@/lib/webhooks";

export async function replayDelivery(deliveryId: string) {
  const admin = await requireAdmin();

  const result = await executeReplayDelivery(
    {
      findDelivery: (id) =>
        prisma.webhookDelivery.findUnique({
          where: { id },
          select: { id: true, event: true, payload: true, status: true, success: true },
        }),
      enqueue: (jobs) => enqueueJobs(jobs),
      audit: (entry) => writeAuditLog(entry),
    },
    admin.id,
    deliveryId,
  );

  if (result.success) {
    revalidatePath("/webhooks");
  }
  return result;
}

export async function resyncRepo(installationId: string, repoFullName?: string) {
  const admin = await requireAdmin();

  const result = await executeResyncRepo(
    {
      findInstallation: (id) =>
        prisma.webhookInstallation.findUnique({
          where: { id },
          select: { id: true, repoFullNames: true, updatedAt: true },
        }),
      findProjectRepos: (conditions) =>
        prisma.projectRepo.findMany({
          where: {
            removedAt: null,
            OR: conditions,
          },
          select: { githubRepoId: true, owner: true, name: true },
          distinct: ["githubRepoId"],
        }),
      enqueue: (jobs) => enqueueJobs(jobs),
      audit: (entry) => writeAuditLog(entry),
    },
    admin.id,
    installationId,
    repoFullName,
  );

  if (result.success) {
    revalidatePath("/webhooks");
  }
  return result;
}
