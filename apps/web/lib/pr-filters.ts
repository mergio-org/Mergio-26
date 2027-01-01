import type { PrLevel, PrScoreStatus } from "@repo/db";

/** The dashboard's four PR states (F-10), plus the in-between ones. */
export const PR_FILTERS = {
  open: { label: "Open", statuses: ["OPEN"] },
  scored: { label: "Scored", statuses: ["SCORED"] },
  awaiting: { label: "Awaiting label", statuses: ["AWAITING_LABEL"] },
  "not-eligible": { label: "Not eligible", statuses: ["NOT_ELIGIBLE"] },
  invalidated: { label: "Invalidated", statuses: ["INVALIDATED"] },
  closed: { label: "Closed", statuses: ["CLOSED"] },
} as const satisfies Record<string, { label: string; statuses: PrScoreStatus[] }>;
export type PrFilter = keyof typeof PR_FILTERS;

export const LEVEL_FILTERS = {
  beginner: "BEGINNER",
  intermediate: "INTERMEDIATE",
  advanced: "ADVANCED",
} as const satisfies Record<string, PrLevel>;
export type LevelFilter = keyof typeof LEVEL_FILTERS;

// `in` also matches inherited keys such as `toString` and `constructor`, which
// let those values reach the Prisma filter and crash the route with a 500.
export const parsePrFilter = (value: string | null | undefined): PrFilter | null =>
  typeof value === "string" && Object.hasOwn(PR_FILTERS, value) ? (value as PrFilter) : null;

export const parseLevelFilter = (value: string | null | undefined): LevelFilter | null =>
  typeof value === "string" && Object.hasOwn(LEVEL_FILTERS, value)
    ? (value as LevelFilter)
    : null;
