import { apiError, apiUser } from "@/lib/api";
import {
  listProgramIssues,
  MAX_LIMIT,
  MAX_PAGE,
  parseIssueSearchParams,
  parseLimit,
  parsePage,
} from "@/lib/issues-server";

const VALID_LEVELS: Set<string> = new Set(["BEGINNER", "INTERMEDIATE", "ADVANCED"]);
const VALID_SORTS: Set<string> = new Set(["newest", "oldest", "points"]);

/**
 * GET /api/v1/issues
 *
 * Aggregates open issues carrying the program label across all tracked active repos.
 *
 * URL Query parameters (URL-synced):
 * - q / search: text search in issue title, repo name, project name, or #number (capped at 80 chars)
 * - level: "BEGINNER" | "INTERMEDIATE" | "ADVANCED"
 * - language / lang: programming language / tech stack (e.g. "Python", "TypeScript", "Go")
 * - project / p: project slug or id
 * - tag / t: project tag or issue label
 * - goodFirstIssue / first: boolean ("true" | "1")
 * - unassignedOnly / unassigned: boolean ("true" | "1")
 * - page: whole number from 1 to 10000 (default: 1)
 * - limit: whole number from 1 to 100 (default: 20)
 * - sort: "newest" | "oldest" | "points" (default: "newest")
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const searchParams = url.searchParams;

  const rawLevel = (searchParams.get("level") || searchParams.get("difficulty"))?.trim().toUpperCase();
  if (rawLevel && !VALID_LEVELS.has(rawLevel)) {
    return apiError(400, 'Invalid level. Allowed values: "BEGINNER", "INTERMEDIATE", "ADVANCED".');
  }

  const rawSort = searchParams.get("sort")?.trim().toLowerCase();
  if (rawSort && !VALID_SORTS.has(rawSort)) {
    return apiError(400, 'Invalid sort. Allowed values: "newest", "oldest", "points".');
  }

  if (parsePage(searchParams.get("page")) === null) {
    return apiError(400, `page must be a whole number from 1 to ${MAX_PAGE}.`);
  }

  if (parseLimit(searchParams.get("limit")) === null) {
    return apiError(400, `limit must be a whole number from 1 to ${MAX_LIMIT}.`);
  }

  const options = parseIssueSearchParams(searchParams);
  const result = await listProgramIssues(options);
  const user = await apiUser();

  return new Response(JSON.stringify(result), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": user ? "private, no-store" : "public, s-maxage=30, stale-while-revalidate=60",
    },
  });
}
