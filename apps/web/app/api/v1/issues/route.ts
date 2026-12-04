import { apiError, json } from "@/lib/api";
import { listProgramIssues, parseIssueSearchParams } from "@/lib/issues";

const VALID_LEVELS: Set<string> = new Set(["BEGINNER", "INTERMEDIATE", "ADVANCED"]);
const VALID_SORTS: Set<string> = new Set(["newest", "oldest", "points"]);

/**
 * GET /api/v1/issues
 * 
 * Aggregates open issues carrying the program label across all tracked active repos.
 * 
 * URL Query parameters (URL-synced):
 * - q / search: text search in issue title, repo name, project name, or #number
 * - level: "BEGINNER" | "INTERMEDIATE" | "ADVANCED"
 * - language / lang: programming language / tech stack (e.g. "Python", "TypeScript", "Go")
 * - project / p: project slug or id
 * - tag / t: project tag or issue label
 * - goodFirstIssue / first: boolean ("true" | "1")
 * - unassignedOnly / unassigned: boolean ("true" | "1")
 * - page: page number (default: 1)
 * - limit: items per page (default: 20, max: 100)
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

  const rawPage = searchParams.get("page");
  if (rawPage) {
    const parsedPage = parseInt(rawPage, 10);
    if (isNaN(parsedPage) || parsedPage < 1) {
      return apiError(400, "page must be a positive integer.");
    }
  }

  const rawLimit = searchParams.get("limit");
  if (rawLimit) {
    const parsedLimit = parseInt(rawLimit, 10);
    if (isNaN(parsedLimit) || parsedLimit < 1 || parsedLimit > 100) {
      return apiError(400, "limit must be an integer between 1 and 100.");
    }
  }

  const options = parseIssueSearchParams(searchParams);
  const result = await listProgramIssues(options);
  return json(result);
}
