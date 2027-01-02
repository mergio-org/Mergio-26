import { prisma } from "@repo/db";
import { Router } from "express";

export const healthRouter = Router();

healthRouter.get("/", async (_req, res) => {
  res.set("Cache-Control", "no-store");
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: "ok", database: "connected" });
  } catch (error) {
    console.error("Database health check failed", error);
    res.status(503).json({ status: "error", database: "unreachable" });
  }
});
