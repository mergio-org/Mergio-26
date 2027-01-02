// Runs only the sync worker, for deployments that keep it out of the API process
// (then set RUN_WORKER=false on the API).
import { prisma } from "@repo/db";
import { createShutdownHandler } from "./shutdown";
import { startWorker } from "./worker";

const stop = startWorker();

const shutdown = createShutdownHandler(async () => {
  await stop();
  await prisma.$disconnect();
});

process.on("SIGINT", () => void shutdown());
process.on("SIGTERM", () => void shutdown());
