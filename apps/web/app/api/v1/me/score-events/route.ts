import type { NextRequest } from "next/server";
import { apiError, apiUser, json, unauthorized } from "@/lib/api";
import { contributorLedger, PAGE_SIZE } from "@/lib/contributor";
import { MAX_PAGE, parsePage } from "@/lib/leaderboard";
import { activeSeason } from "@/lib/projects-server";

/**
 * GET /api/v1/me/score-events?page=2 — the signed-in contributor's points ledger this season,
 * newest first. `held` entries were cut by the daily cap and count from `effectiveAt`.
 */
export async function GET(request: NextRequest) {
  const user = await apiUser();
  if (!user) return unauthorized();
  const page = parsePage(request.nextUrl.searchParams.get("page"));
  if (page === null) return apiError(400, `page must be a whole number from 1 to ${MAX_PAGE}`);
  const season = await activeSeason();
  if (!season) return json({ season: null, entries: [], page: 1, pageSize: PAGE_SIZE, total: 0, pages: 1 });
  const result = await contributorLedger(user.id, season, { page });
  return json({ season: { slug: season.slug, name: season.name }, ...result });
}
