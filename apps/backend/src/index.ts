import { prisma } from "@repo/db";
import { app } from "./app";
import { env } from "./env";
import { closeServer, createShutdownHandler } from "./shutdown";
import { startWorker } from "./worker";

const server = app.listen(env.port, () => {
  console.log(`Backend running on http://localhost:${env.port}`);
});

const stopWorker = env.runWorker ? startWorker() : null;

const shutdown = createShutdownHandler(async () => {
  // Drain HTTP requests and worker loops before disconnecting Prisma so neither loses the DB.
  await Promise.all([closeServer(server), stopWorker?.()]);
  await prisma.$disconnect();
});

process.on("SIGINT", () => void shutdown());
process.on("SIGTERM", () => void shutdown());
