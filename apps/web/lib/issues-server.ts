import "server-only";
import { prisma, type Prisma, type PrLevel } from "@repo/db";
import { LEVEL_NAMES, resolveRules, type ScoringRules } from "@repo/scoring";
import { activeProgramRepoWhere } from "./issues";
import { MAX_PAGE, parsePage } from "./leaderboard";
import { activeSeason } from "./projects-server";
import {
  buildIssueSearchQuery,
  type FormattedProgramIssue,
  type IssueQueryOptions,
  type IssueSort,
  type IssuesListResult,
} from "./issues-query";

export {
  buildIssueSearchQuery,
  MAX_PAGE,
  parsePage,
  type FormattedProgramIssue,
  type IssueQueryOptions,
  type IssueSort,
  type IssuesListResult,
};

export const GOOD_FIRST_ISSUE_LABELS = [
  "good first issue",
  "good-first-issue",
  "Good First Issue",
  "good_first_issue",
] as const;

export const MAX_QUERY_LENGTH = 80;
export const DEFAULT_LIMIT = 20;
export const MAX_LIMIT = 100;

const ISSUE_NUMBER_RE = /^#?(\d{1,9})$/;

/** Canonical language and tech stack aliases stored in a Map to avoid prototype lookups. */
export const LANGUAGE_ALIASES = new Map<string, string>([
  ["js", "JavaScript"],
  ["javascript", "JavaScript"],
  ["ts", "TypeScript"],
  ["typescript", "TypeScript"],
  ["py", "Python"],
  ["python", "Python"],
  ["go", "Go"],
  ["golang", "Go"],
  ["rs", "Rust"],
  ["rust", "Rust"],
  ["rb", "Ruby"],
  ["ruby", "Ruby"],
  ["java", "Java"],
  ["cpp", "C++"],
  ["c++", "C++"],
  ["csharp", "C#"],
  ["c#", "C#"],
  ["cs", "C#"],
  ["php", "PHP"],
  ["swift", "Swift"],
  ["kotlin", "Kotlin"],
  ["kt", "Kotlin"],
  ["dart", "Dart"],
  ["flutter", "Flutter"],
  ["react", "React"],
  ["nextjs", "Next.js"],
  ["next.js", "Next.js"],
  ["vue", "Vue"],
  ["svelte", "Svelte"],
]);

/** Normalizes a language name using canonical naming conventions (e.g., 'ts' -> 'TypeScript'). */
export function normaliseLanguage(lang: string): string {
  const trimmed = lang.trim();
  return LANGUAGE_ALIASES.get(trimmed.toLowerCase()) ?? trimmed;
}

/** Strictly parses ?limit=: 20 when missing, null when invalid or outside 1..100. */
export function parseLimit(raw: string | null | undefined): number | null {
  if (raw == null || raw === "") return DEFAULT_LIMIT;
  if (!/^\d{1,3}$/.test(raw)) return null;
  const limit = Number(raw);
  return limit >= 1 && limit <= MAX_LIMIT ? limit : null;
}

function isGoodFirstIssueLabel(label: string): boolean {
  const normalized = label.trim().toLowerCase().replace(/[-_]/g, " ");
  return normalized === "good first issue";
}

function languageLabelVariants(lang: string): string[] {
  const canonical = normaliseLanguage(lang);
  const canonicalLower = canonical.toLowerCase();
  const variants = new Set<string>([lang, canonical, canonicalLower, canonical.toUpperCase()]);
  for (const [alias, target] of LANGUAGE_ALIASES.entries()) {
    if (target.toLowerCase() === canonicalLower) {
      variants.add(alias);
      variants.add(alias.toUpperCase());
      variants.add(target);
    }
  }
  return Array.from(variants);
}

/**
 * Parses raw searchParams (from Request URL in API routes or Page Server Components)
 * into validated, length-capped IssueQueryOptions.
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

  const getCapped = (...keys: string[]): string | undefined => {
    for (const key of keys) {
      const value = getParam(key);
      if (value) return value.slice(0, MAX_QUERY_LENGTH);
    }
    return undefined;
  };

  const getBool = (...keys: string[]): boolean | undefined => {
    for (const key of keys) {
      const val = getParam(key)?.toLowerCase();
      if (val === "true" || val === "1") return true;
      if (val === "false" || val === "0") return false;
    }
    return undefined;
  };

  const q = getCapped("q", "search", "query");

  const rawLevel = getCapped("level", "difficulty")?.toUpperCase();
  const level =
    rawLevel === "BEGINNER" || rawLevel === "INTERMEDIATE" || rawLevel === "ADVANCED"
      ? (rawLevel as PrLevel)
      : undefined;

  const rawLanguage = getCapped("language", "lang", "languages", "tech", "techStack");
  const language = rawLanguage ? normaliseLanguage(rawLanguage) : undefined;

  const project = getCapped("project", "p");
  const tag = getCapped("tag", "t");

  const goodFirstIssue = getBool("goodFirstIssue", "good_first_issue", "goodFirst", "first");
  const unassignedOnly = getBool("unassignedOnly", "unassigned", "unassigned_only");

  const rawSort = getParam("sort")?.toLowerCase();
  const sort: IssueSort | undefined =
    rawSort === "newest" || rawSort === "oldest" || rawSort === "points"
      ? rawSort
      : undefined;

  const page = parsePage(getParam("page")) ?? 1;
  const limit = parseLimit(getParam("limit")) ?? DEFAULT_LIMIT;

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

/** Lists open program issues across all tracked active repos with filtering & pagination. */
export async function listProgramIssues(
  options: IssueQueryOptions = {},
): Promise<IssuesListResult> {
  const season = await activeSeason();
  if (!season) {
    return {
      season: null,
      issues: [],
      pagination: { total: 0, page: 1, limit: DEFAULT_LIMIT, totalPages: 0, hasMore: false },
      facets: {
        languages: [],
        projects: [],
        counts: { total: 0, beginner: 0, intermediate: 0, advanced: 0, unassigned: 0, goodFirstIssue: 0 },
      },
    };
  }

  const rules: ScoringRules = resolveRules(season.scoringRules);

  const page = Math.min(MAX_PAGE, Math.max(1, options.page ?? 1));
  const limit = Math.min(MAX_LIMIT, Math.max(1, options.limit ?? DEFAULT_LIMIT));
  const skip = (page - 1) * limit;

  // Fetch approved active projects in this season once: used for both language matching and facets.
  const activeProjects = await prisma.project.findMany({
    where: {
      seasonId: season.id,
      status: "APPROVED",
      repos: { some: activeProgramRepoWhere(season.id) },
    },
    select: { id: true, slug: true, name: true, techStack: true },
    orderBy: { name: "asc" },
  });

  // Base scope: only open issues in tracked, approved repos of approved projects for this season.
  const baseWhere: Prisma.ProgramIssueWhereInput = {
    state: "OPEN",
    repo: activeProgramRepoWhere(season.id),
  };

  const andConditions: Prisma.ProgramIssueWhereInput[] = [baseWhere];

  // Project filter (slug or ID)
  if (options.project) {
    const proj = options.project.trim().slice(0, MAX_QUERY_LENGTH);
    andConditions.push({
      repo: {
        project: {
          OR: [{ slug: proj }, { id: proj }],
        },
      },
    });
  }

  // Language filter: match normalized project techStack (so facet "TypeScript" finds "TS") + label aliases
  if (options.language) {
    const lang = options.language.trim().slice(0, MAX_QUERY_LENGTH);
    const targetLower = normaliseLanguage(lang).toLowerCase();

    const matchingProjectIds = activeProjects
      .filter((p) => p.techStack.some((t) => normaliseLanguage(t).toLowerCase() === targetLower))
      .map((p) => p.id);

    const labelVariants = languageLabelVariants(lang);

    andConditions.push({
      OR: [
        ...(matchingProjectIds.length > 0 ? [{ repo: { projectId: { in: matchingProjectIds } } }] : []),
        { labels: { hasSome: labelVariants } },
      ],
    });
  }

  // Tag filter (match project techStack case-insensitively or issue label)
  if (options.tag) {
    const tag = options.tag.trim().slice(0, MAX_QUERY_LENGTH);
    const tagLower = tag.toLowerCase();
    const matchingTagProjectIds = activeProjects
      .filter((p) => p.techStack.some((t) => t.toLowerCase() === tagLower))
      .map((p) => p.id);

    andConditions.push({
      OR: [
        ...(matchingTagProjectIds.length > 0 ? [{ repo: { projectId: { in: matchingTagProjectIds } } }] : []),
        { labels: { has: tag } },
      ],
    });
  }

  if (options.level) {
    andConditions.push({ level: options.level });
  }

  if (options.unassignedOnly) {
    andConditions.push({ assigneeCount: 0 });
  }

  if (options.goodFirstIssue) {
    andConditions.push({
      labels: { hasSome: [...GOOD_FIRST_ISSUE_LABELS] },
    });
  }

  // Text search: title, repo owner/name, project name, and strict <= 9-digit issue #number
  if (options.q && options.q.trim()) {
    const query = options.q.trim().slice(0, MAX_QUERY_LENGTH);
    const searchConditions: Prisma.ProgramIssueWhereInput[] = [
      { title: { contains: query, mode: "insensitive" } },
      { repo: { name: { contains: query, mode: "insensitive" } } },
      { repo: { owner: { contains: query, mode: "insensitive" } } },
      { repo: { project: { name: { contains: query, mode: "insensitive" } } } },
    ];
    const numMatch = ISSUE_NUMBER_RE.exec(query);
    if (numMatch) {
      searchConditions.push({ number: Number(numMatch[1]) });
    }
    andConditions.push({ OR: searchConditions });
  }

  const where: Prisma.ProgramIssueWhereInput = { AND: andConditions };

  let orderBy: Prisma.ProgramIssueOrderByWithRelationInput[] = [{ githubCreatedAt: "desc" }];
  if (options.sort === "oldest") {
    orderBy = [{ githubCreatedAt: "asc" }];
  } else if (options.sort === "points") {
    orderBy = [{ level: { sort: "desc", nulls: "last" } }, { githubCreatedAt: "desc" }];
  }

  const [total, rawIssues, levelGroups, totalUnassigned, totalGoodFirst] = await Promise.all([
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
    prisma.programIssue.groupBy({
      by: ["level"],
      where: baseWhere,
      _count: { _all: true },
    }),
    prisma.programIssue.count({ where: { ...baseWhere, assigneeCount: 0 } }),
    prisma.programIssue.count({
      where: { ...baseWhere, labels: { hasSome: [...GOOD_FIRST_ISSUE_LABELS] } },
    }),
  ]);

  let totalOpen = 0;
  let totalBeginner = 0;
  let totalIntermediate = 0;
  let totalAdvanced = 0;
  for (const row of levelGroups) {
    const count = row._count._all;
    totalOpen += count;
    if (row.level === "BEGINNER") totalBeginner = count;
    else if (row.level === "INTERMEDIATE") totalIntermediate = count;
    else if (row.level === "ADVANCED") totalAdvanced = count;
  }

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
