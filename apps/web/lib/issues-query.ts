import type { PrLevel } from "@repo/db";

export type IssueSort = "newest" | "oldest" | "points";

export type IssueQueryOptions = {
  q?: string;
  level?: PrLevel | null;
  language?: string;
  project?: string;
  tag?: string;
  goodFirstIssue?: boolean;
  unassignedOnly?: boolean;
  page?: number;
  limit?: number;
  sort?: IssueSort;
};

export type FormattedProgramIssue = {
  id: string;
  number: number;
  title: string;
  url: string;
  level: PrLevel | null;
  levelName: string | null;
  points: number | null;
  labels: string[];
  isGoodFirstIssue: boolean;
  assigneeCount: number;
  isUnassigned: boolean;
  githubCreatedAt: string;
  githubUpdatedAt: string;
  repo: {
    id: string;
    owner: string;
    name: string;
    fullName: string;
  };
  project: {
    id: string;
    slug: string;
    name: string;
    techStack: string[];
  };
};

export type IssuesListResult = {
  season: {
    id: string;
    slug: string;
    name: string;
  } | null;
  issues: FormattedProgramIssue[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    hasMore: boolean;
  };
  facets: {
    languages: string[];
    projects: { slug: string; name: string }[];
    counts: {
      total: number;
      beginner: number;
      intermediate: number;
      advanced: number;
      unassigned: number;
      goodFirstIssue: number;
    };
  };
};

/** Builds a clean, bookmarkable URL query string from IssueQueryOptions for URL syncing. */
export function buildIssueSearchQuery(options: IssueQueryOptions): string {
  const params = new URLSearchParams();

  if (options.q) params.set("q", options.q);
  if (options.level) params.set("level", options.level);
  if (options.language) params.set("language", options.language);
  if (options.project) params.set("project", options.project);
  if (options.tag) params.set("tag", options.tag);
  if (options.goodFirstIssue) params.set("goodFirstIssue", "true");
  if (options.unassignedOnly) params.set("unassignedOnly", "true");
  if (options.sort && options.sort !== "newest") params.set("sort", options.sort);
  if (options.page && options.page > 1) params.set("page", String(options.page));
  if (options.limit && options.limit !== 20) params.set("limit", String(options.limit));

  const str = params.toString();
  return str ? `?${str}` : "";
}
