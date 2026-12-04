import "server-only";
import { prisma, type Prisma, type PrLevel } from "@repo/db";
import { LEVEL_NAMES, resolveRules, type ScoringRules } from "@repo/scoring";
import { activeSeason } from "./projects-server";

export const GOOD_FIRST_ISSUE_LABELS = [
  "good first issue",
  "good-first-issue",
  "Good First Issue",
  "good_first_issue",
] as const;

/** Canonical language and tech stack aliases for normalization. */
export const LANGUAGE_ALIASES: Record<string, string> = {
  js: "JavaScript",
  javascript: "JavaScript",
  ts: "TypeScript",
  typescript: "TypeScript",
  py: "Python",
  python: "Python",
  go: "Go",
  golang: "Go",
  rs: "Rust",
  rust: "Rust",
  rb: "Ruby",
  ruby: "Ruby",
  java: "Java",
  cpp: "C++",
  "c++": "C++",
  csharp: "C#",
  "c#": "C#",
  cs: "C#",
  php: "PHP",
  swift: "Swift",
  kotlin: "Kotlin",
  kt: "Kotlin",
  dart: "Dart",
  flutter: "Flutter",
  react: "React",
  nextjs: "Next.js",
  "next.js": "Next.js",
  vue: "Vue",
  svelte: "Svelte",
};

/** Normalizes a language name using canonical naming conventions (e.g., 'ts' -> 'TypeScript'). */
export function normaliseLanguage(lang: string): string {
  const trimmed = lang.trim();
  const lower = trimmed.toLowerCase();
  return LANGUAGE_ALIASES[lower] ?? trimmed;
}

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
  sort?: "newest" | "oldest" | "points";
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

function isGoodFirstIssueLabel(label: string): boolean {
  const normalized = label.trim().toLowerCase().replace(/[-_]/g, " ");
  return normalized === "good first issue";
}

/**
 * Parses raw searchParams (from Request URL in API routes or Page Server Components)
 * into validated, strongly-typed IssueQueryOptions.
 */
export function parseIssueSearchParams(
  rawParams: URLSearchParams | Record<string, string | string[] | undefined>,
): IssueQueryOptions {
  const getParam = (key: string): string | undefined => {
    if (rawParams instanceof URLSearchParams) {
      return rawParams.get(key)?.trim() || undefined;
    }
    const val = rawParams[key];
    if (Array.isArray(val)) return val[0]?.trim() || undefined;
    return val?.trim() || undefined;
  };

  const getBool = (...keys: string[]): boolean | undefined => {
    for (const key of keys) {
      const val = getParam(key)?.toLowerCase();
      if (val === "true" || val === "1") return true;
      if (val === "false" || val === "0") return false;
    }
    return undefined;
  };

  // Search keyword (aliases: q, search, query)
  const q = getParam("q") || getParam("search") || getParam("query");

  // Level
  const rawLevel = (getParam("level") || getParam("difficulty"))?.toUpperCase();
  const level =
    rawLevel === "BEGINNER" || rawLevel === "INTERMEDIATE" || rawLevel === "ADVANCED"
      ? (rawLevel as PrLevel)
      : undefined;

  // Language (aliases: language, lang, languages, tech, techStack)
  const rawLanguage =
    getParam("language") ||
    getParam("lang") ||
    getParam("languages") ||
    getParam("tech") ||
    getParam("techStack");
  const language = rawLanguage ? normaliseLanguage(rawLanguage) : undefined;

  // Project (aliases: project, p)
  const project = getParam("project") || getParam("p");

  // Tag (aliases: tag, t)
  const tag = getParam("tag") || getParam("t");

  // Good first issue (aliases: goodFirstIssue, good_first_issue, goodFirst, first)
  const goodFirstIssue = getBool("goodFirstIssue", "good_first_issue", "goodFirst", "first");

  // Unassigned only (aliases: unassignedOnly, unassigned, unassigned_only)
  const unassignedOnly = getBool("unassignedOnly", "unassigned", "unassigned_only");

  // Sort
  const rawSort = getParam("sort")?.toLowerCase();
  const sort =
    rawSort === "newest" || rawSort === "oldest" || rawSort === "points"
      ? (rawSort as "newest" | "oldest" | "points")
      : undefined;

  // Page & Limit
  const rawPage = parseInt(getParam("page") || "1", 10);
  const page = !isNaN(rawPage) && rawPage >= 1 ? rawPage : 1;

  const rawLimit = parseInt(getParam("limit") || "20", 10);
  const limit = !isNaN(rawLimit) && rawLimit >= 1 && rawLimit <= 100 ? rawLimit : 20;

  return {
    q,
    level,
    language,
    project,
    tag,
    goodFirstIssue,
    unassignedOnly,
    page,
    limit,
    sort,
  };
}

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

/** Lists open program issues across all tracked active repos with filtering & pagination. */
export async function listProgramIssues(
  options: IssueQueryOptions = {},
): Promise<IssuesListResult> {
  const season = await activeSeason();
  if (!season) {
    return {
      season: null,
      issues: [],
      pagination: { total: 0, page: 1, limit: 20, totalPages: 0, hasMore: false },
      facets: {
        languages: [],
        projects: [],
        counts: { total: 0, beginner: 0, intermediate: 0, advanced: 0, unassigned: 0, goodFirstIssue: 0 },
      },
    };
  }

  const rules: ScoringRules = resolveRules(season.scoringRules);

  const page = Math.max(1, options.page ?? 1);
  const limit = Math.min(100, Math.max(1, options.limit ?? 20));
  const skip = (page - 1) * limit;

  // Base scope: only open issues in tracked, approved repos of approved projects for this season.
  const baseWhere: Prisma.ProgramIssueWhereInput = {
    state: "OPEN",
    repo: {
      approval: "APPROVED",
      removedAt: null,
      trackingStatus: "ACTIVE",
      project: {
        seasonId: season.id,
        status: "APPROVED",
      },
    },
  };

  const andConditions: Prisma.ProgramIssueWhereInput[] = [baseWhere];

  // Project filter (slug or ID)
  if (options.project) {
    const proj = options.project.trim();
    andConditions.push({
      repo: {
        project: {
          OR: [{ slug: proj }, { id: proj }],
        },
      },
    });
  }

  // Language filter with case-insensitive matching & label fallback
  if (options.language) {
    const lang = options.language.trim();
    const langLower = lang.toLowerCase();

    // Query project IDs in this season whose techStack matches the requested language case-insensitively
    const seasonProjects = await prisma.project.findMany({
      where: { seasonId: season.id, status: "APPROVED" },
      select: { id: true, techStack: true },
    });

    const matchingProjectIds = seasonProjects
      .filter((p) => p.techStack.some((t) => t.toLowerCase() === langLower))
      .map((p) => p.id);

    const variants = [
      lang,
      lang.toLowerCase(),
      lang.toUpperCase(),
      lang.charAt(0).toUpperCase() + lang.slice(1).toLowerCase(),
    ];

    andConditions.push({
      OR: [
        ...(matchingProjectIds.length > 0 ? [{ repo: { projectId: { in: matchingProjectIds } } }] : []),
        { labels: { hasSome: variants } },
        { repo: { project: { techStack: { has: lang } } } },
      ],
    });
  }

  // Tag filter
  if (options.tag) {
    const tag = options.tag.trim();
    andConditions.push({
      OR: [
        { repo: { project: { techStack: { has: tag } } } },
        { labels: { has: tag } },
      ],
    });
  }

  // Level filter
  if (options.level) {
    andConditions.push({ level: options.level });
  }

  // Unassigned filter
  if (options.unassignedOnly) {
    andConditions.push({ assigneeCount: 0 });
  }

  // Good first issue filter
  if (options.goodFirstIssue) {
    andConditions.push({
      labels: {
        hasSome: [...GOOD_FIRST_ISSUE_LABELS],
      },
    });
  }

  // Text search (keyword in title, repo, project, or issue number)
  if (options.q && options.q.trim()) {
    const query = options.q.trim();
    const queryNumber = parseInt(query.replace(/^#/, ""), 10);
    const searchConditions: Prisma.ProgramIssueWhereInput[] = [
      { title: { contains: query, mode: "insensitive" } },
      { repo: { name: { contains: query, mode: "insensitive" } } },
      { repo: { owner: { contains: query, mode: "insensitive" } } },
      { repo: { project: { name: { contains: query, mode: "insensitive" } } } },
    ];
    if (!isNaN(queryNumber)) {
      searchConditions.push({ number: queryNumber });
    }
    andConditions.push({ OR: searchConditions });
  }

  const where: Prisma.ProgramIssueWhereInput = { AND: andConditions };

  // Sorting
  let orderBy: Prisma.ProgramIssueOrderByWithRelationInput[] = [{ githubCreatedAt: "desc" }];
  if (options.sort === "oldest") {
    orderBy = [{ githubCreatedAt: "asc" }];
  } else if (options.sort === "points") {
    // Advanced (50 pts) -> Intermediate (25 pts) -> Beginner (10 pts), unlabelled last
    orderBy = [{ level: { sort: "desc", nulls: "last" } }, { githubCreatedAt: "desc" }];
  }

  // Query issues and total count in parallel
  const [total, rawIssues] = await Promise.all([
    prisma.programIssue.count({ where }),
    prisma.programIssue.findMany({
      where,
      orderBy,
      skip,
      take: limit,
      select: {
        id: true,
        number: true,
        title: true,
        url: true,
        level: true,
        labels: true,
        assigneeCount: true,
        githubCreatedAt: true,
        githubUpdatedAt: true,
        repo: {
          select: {
            id: true,
            owner: true,
            name: true,
            project: {
              select: {
                id: true,
                slug: true,
                name: true,
                techStack: true,
              },
            },
          },
        },
      },
    }),
  ]);

  const issues: FormattedProgramIssue[] = rawIssues.map((issue) => {
    const isGoodFirst = issue.labels.some(isGoodFirstIssueLabel);
    const levelName = issue.level ? LEVEL_NAMES[issue.level] : null;
    const points = issue.level ? rules.points.levels[issue.level] : null;

    return {
      id: issue.id,
      number: issue.number,
      title: issue.title,
      url: issue.url,
      level: issue.level,
      levelName,
      points,
      labels: issue.labels,
      isGoodFirstIssue: isGoodFirst,
      assigneeCount: issue.assigneeCount,
      isUnassigned: issue.assigneeCount === 0,
      githubCreatedAt: issue.githubCreatedAt.toISOString(),
      githubUpdatedAt: issue.githubUpdatedAt.toISOString(),
      repo: {
        id: issue.repo.id,
        owner: issue.repo.owner,
        name: issue.repo.name,
        fullName: `${issue.repo.owner}/${issue.repo.name}`,
      },
      project: {
        id: issue.repo.project.id,
        slug: issue.repo.project.slug,
        name: issue.repo.project.name,
        techStack: issue.repo.project.techStack,
      },
    };
  });

  // Calculate facets & counts across the active season's open issues
  const [totalOpen, totalBeginner, totalIntermediate, totalAdvanced, totalUnassigned, totalGoodFirst, activeProjects] =
    await Promise.all([
      prisma.programIssue.count({ where: baseWhere }),
      prisma.programIssue.count({ where: { ...baseWhere, level: "BEGINNER" } }),
      prisma.programIssue.count({ where: { ...baseWhere, level: "INTERMEDIATE" } }),
      prisma.programIssue.count({ where: { ...baseWhere, level: "ADVANCED" } }),
      prisma.programIssue.count({ where: { ...baseWhere, assigneeCount: 0 } }),
      prisma.programIssue.count({
        where: { ...baseWhere, labels: { hasSome: [...GOOD_FIRST_ISSUE_LABELS] } },
      }),
      prisma.project.findMany({
        where: {
          seasonId: season.id,
          status: "APPROVED",
          repos: { some: { approval: "APPROVED", removedAt: null, trackingStatus: "ACTIVE" } },
        },
        select: { slug: true, name: true, techStack: true },
        orderBy: { name: "asc" },
      }),
    ]);

  const languagesSet = new Set<string>();
  for (const proj of activeProjects) {
    for (const tech of proj.techStack) {
      if (tech && tech.trim()) {
        languagesSet.add(normaliseLanguage(tech.trim()));
      }
    }
  }

  const totalPages = Math.ceil(total / limit);

  return {
    season: { id: season.id, slug: season.slug, name: season.name },
    issues,
    pagination: {
      total,
      page,
      limit,
      totalPages,
      hasMore: page < totalPages,
    },
    facets: {
      languages: Array.from(languagesSet).sort(),
      projects: activeProjects.map((p) => ({ slug: p.slug, name: p.name })),
      counts: {
        total: totalOpen,
        beginner: totalBeginner,
        intermediate: totalIntermediate,
        advanced: totalAdvanced,
        unassigned: totalUnassigned,
        goodFirstIssue: totalGoodFirst,
      },
    },
  };
}
