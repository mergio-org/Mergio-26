"use client";

import type { PrLevel } from "@repo/db";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useTransition } from "react";
import { Icon } from "@/components/landing/icon";
import { formatDate, plural } from "@/lib/format";
import { safeExternalIssueUrl } from "@/lib/issues";
import {
  buildIssueSearchQuery,
  type IssueQueryOptions,
  type IssueSort,
  type IssuesListResult,
} from "@/lib/issues-query";

function issueHref(options: IssueQueryOptions): string {
  return `/issues${buildIssueSearchQuery(options)}`;
}

function hasActiveFilters(filters: IssueQueryOptions): boolean {
  return Boolean(
    filters.q ||
      filters.level ||
      filters.language ||
      filters.project ||
      filters.tag ||
      filters.goodFirstIssue ||
      filters.unassignedOnly ||
      (filters.sort && filters.sort !== "newest"),
  );
}

export function IssuesBrowser({
  result,
  filters,
}: {
  result: IssuesListResult;
  filters: IssueQueryOptions;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const searchRef = useRef<HTMLInputElement>(null);

  const { issues, pagination, facets } = result;
  const { counts } = facets;

  function navigate(patch: Partial<IssueQueryOptions>) {
    const qFromInput = searchRef.current?.value.trim() || undefined;
    const next: IssueQueryOptions = {
      ...filters,
      q: "q" in patch ? patch.q : qFromInput,
      ...patch,
      page: patch.page ?? 1,
    };
    startTransition(() => {
      router.push(issueHref(next));
    });
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    navigate({ q: searchRef.current?.value.trim() || undefined, page: 1 });
  }

  const levelTabs: { label: string; value: PrLevel | undefined; count: number }[] = [
    { label: "All", value: undefined, count: counts.total },
    { label: "Beginner", value: "BEGINNER", count: counts.beginner },
    { label: "Intermediate", value: "INTERMEDIATE", count: counts.intermediate },
    { label: "Advanced", value: "ADVANCED", count: counts.advanced },
  ];

  const startIndex = pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1;
  const endIndex = Math.min(pagination.total, pagination.page * pagination.limit);

  return (
    <div className={pending ? "w-full opacity-75 transition-opacity" : "w-full"}>
      {/* Level tabs */}
      <nav aria-label="Filter by difficulty" className="mt-7 flex flex-wrap gap-2">
        {levelTabs.map((tab) => {
          const active = (filters.level ?? undefined) === tab.value;
          return (
            <Link
              key={tab.label}
              href={issueHref({ ...filters, level: tab.value, page: 1 })}
              aria-current={active ? "page" : undefined}
              className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm transition-colors ${
                active
                  ? "border-(color:--ice) bg-(color:--ice-soft) text-(color:--text)"
                  : "border-(color:--border-strong) text-(color:--muted) hover:text-(color:--text)"
              }`}
            >
              <span>{tab.label}</span>
              <span className="font-mono text-xs text-(color:--dim)">{tab.count}</span>
            </Link>
          );
        })}
      </nav>

      {/* Search & Filter Controls */}
      <form
        method="GET"
        action="/issues"
        onSubmit={handleSubmit}
        className="panel mt-5 p-5"
      >
        {filters.level && <input type="hidden" name="level" value={filters.level} />}
        {filters.tag && <input type="hidden" name="tag" value={filters.tag} />}

        <div className="flex flex-wrap items-end gap-3">
          <label className="field min-w-60 flex-1">
            <span className="mb-1.5 text-sm text-(color:--muted)">Search issues</span>
            <input
              ref={searchRef}
              key={filters.q ?? ""}
              type="search"
              name="q"
              defaultValue={filters.q ?? ""}
              placeholder="Title, repo, project, or #number"
            />
          </label>

          {facets.languages.length > 0 && (
            <label className="field min-w-40 flex-1 sm:max-w-48">
              <span className="mb-1.5 text-sm text-(color:--muted)">Language</span>
              <select
                name="language"
                value={filters.language ?? ""}
                onChange={(e) => navigate({ language: e.target.value || undefined })}
              >
                <option value="">Any language</option>
                {facets.languages.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </select>
            </label>
          )}

          {facets.projects.length > 0 && (
            <label className="field min-w-44 flex-1 sm:max-w-56">
              <span className="mb-1.5 text-sm text-(color:--muted)">Project</span>
              <select
                name="project"
                value={filters.project ?? ""}
                onChange={(e) => navigate({ project: e.target.value || undefined })}
              >
                <option value="">All projects</option>
                {facets.projects.map((proj) => (
                  <option key={proj.slug} value={proj.slug}>
                    {proj.name}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className="field min-w-36 sm:max-w-44">
            <span className="mb-1.5 text-sm text-(color:--muted)">Sort by</span>
            <select
              name="sort"
              value={filters.sort ?? "newest"}
              onChange={(e) => navigate({ sort: e.target.value as IssueSort })}
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="points">Highest points</option>
            </select>
          </label>

          <button className="btn btn-ghost btn-sm mb-0.5" type="submit">
            Apply
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-(color:--border) pt-3.5">
          <div className="flex flex-wrap items-center gap-4 text-sm">
            <label className="inline-flex cursor-pointer items-center gap-2 text-(color:--muted) hover:text-(color:--text)">
              <input
                type="checkbox"
                name="unassignedOnly"
                value="true"
                checked={Boolean(filters.unassignedOnly)}
                onChange={(e) => navigate({ unassignedOnly: e.target.checked || undefined })}
              />
              <span>Unassigned only</span>
              <span className="font-mono text-xs text-(color:--dim)">({counts.unassigned})</span>
            </label>

            <label className="inline-flex cursor-pointer items-center gap-2 text-(color:--muted) hover:text-(color:--text)">
              <input
                type="checkbox"
                name="goodFirstIssue"
                value="true"
                checked={Boolean(filters.goodFirstIssue)}
                onChange={(e) => navigate({ goodFirstIssue: e.target.checked || undefined })}
              />
              <span>Good first issue</span>
              <span className="font-mono text-xs text-(color:--dim)">({counts.goodFirstIssue})</span>
            </label>

            {filters.tag && (
              <Link
                href={issueHref({ ...filters, tag: undefined, page: 1 })}
                className="inline-flex items-center gap-1.5 rounded-full border border-(color:--ice) bg-(color:--ice-soft) px-2.5 py-0.5 font-mono text-xs text-(color:--text)"
                title="Remove tag filter"
              >
                <span>Tag: {filters.tag}</span>
                <span aria-hidden="true">×</span>
              </Link>
            )}
          </div>

          {hasActiveFilters(filters) && (
            <Link
              href="/issues"
              className="text-sm text-(color:--muted) hover:text-(color:--text)"
            >
              Clear filters
            </Link>
          )}
        </div>
      </form>

      {/* Results list */}
      {issues.length > 0 ? (
        <ul className="mt-5 grid list-none gap-4 p-0 lg:grid-cols-2">
          {issues.map((issue) => {
            const safeUrl = safeExternalIssueUrl(issue.url) ?? "#";
            return (
            <li key={issue.id}>
              <article className="panel flex h-full flex-col gap-3.5 p-6 transition-colors hover:border-(color:--panel-border-strong)">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2 font-mono text-xs">
                    <span className="text-(color:--ice)">
                      <Icon name="issue" size={14} />
                    </span>
                    <span className="truncate text-(color:--ice)">
                      {issue.repo.fullName}#{issue.number}
                    </span>
                    <span className="text-(color:--dim)" aria-hidden="true">
                      ·
                    </span>
                    <Link
                      href={`/projects/${issue.project.slug}`}
                      className="truncate text-(color:--muted) hover:text-(color:--text)"
                    >
                      {issue.project.name}
                    </Link>
                  </div>

                  <div className="flex items-center gap-2">
                    {issue.levelName && (
                      <span className="rounded-full border border-(color:--ice) bg-(color:--ice-soft) px-2.5 py-0.5 font-mono text-[11px] text-(color:--text)">
                        {issue.levelName}
                        {issue.points !== null ? ` · ${issue.points} pts` : ""}
                      </span>
                    )}
                    <span
                      className={`font-mono text-[11px] ${
                        issue.isUnassigned ? "text-(color:--green)" : "text-(color:--dim)"
                      }`}
                    >
                      {issue.isUnassigned ? "Unassigned" : plural(issue.assigneeCount, "assignee")}
                    </span>
                  </div>
                </div>

                <h2 className="m-0 text-base leading-snug font-semibold">
                  <a
                    href={safeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="break-words text-(color:--text) hover:text-(color:--ice)"
                  >
                    {issue.title}
                  </a>
                </h2>

                {(issue.isGoodFirstIssue || issue.labels.length > 0 || issue.project.techStack.length > 0) && (
                  <ul className="flex list-none flex-wrap gap-1.5 p-0">
                    {issue.isGoodFirstIssue && (
                      <li className="inline-flex items-center gap-1 rounded-full border border-(color:--gold) px-2.5 py-0.5 font-mono text-[11px] text-(color:--gold)">
                        <Icon name="sprout" size={12} />
                        Good first issue
                      </li>
                    )}
                    {issue.labels
                      .filter((label) => label.trim().toLowerCase().replace(/[-_]/g, " ") !== "good first issue")
                      .slice(0, 5)
                      .map((label) => (
                        <li key={label}>
                          <Link
                            href={issueHref({ ...filters, tag: label, page: 1 })}
                            className="inline-block rounded-full border border-(color:--border-strong) px-2.5 py-0.5 font-mono text-[11px] text-(color:--muted) transition-colors hover:text-(color:--text)"
                          >
                            {label}
                          </Link>
                        </li>
                      ))}
                  </ul>
                )}

                <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-(color:--border) pt-3">
                  <span className="font-mono text-xs text-(color:--dim)">
                    Opened {formatDate(new Date(issue.githubCreatedAt))}
                  </span>

                  <a
                    href={safeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-ghost btn-sm"
                  >
                    <Icon name="github" size={14} />
                    Open on GitHub
                  </a>
                </div>
              </article>
            </li>
            );
          })}
        </ul>
      ) : (
        <div className="panel mt-5 p-10 text-center">
          <h2 className="text-xl font-semibold">No matching open issues</h2>
          <p className="mx-auto mt-2 max-w-md text-(color:--muted)">
            {hasActiveFilters(filters)
              ? "Try broadening your search, removing a label filter, or switching difficulty."
              : "Open program issues appear here automatically as maintainers label them on GitHub."}
          </p>
          {hasActiveFilters(filters) && (
            <Link href="/issues" className="btn btn-primary mt-5">
              Show all issues
            </Link>
          )}
        </div>
      )}

      {/* Footer / Pagination */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
        <p className="m-0 font-mono text-xs text-(color:--dim)">
          {pagination.total > 0
            ? `Showing ${startIndex}–${endIndex} of ${plural(pagination.total, "open issue")}`
            : "0 open issues"}
        </p>

        {pagination.totalPages > 1 && (
          <nav aria-label="Pages" className="flex items-center gap-3">
            {pagination.page > 1 && (
              <Link
                className="btn btn-ghost btn-sm"
                href={issueHref({ ...filters, page: pagination.page - 1 })}
              >
                Previous
              </Link>
            )}
            <span className="font-mono text-xs text-(color:--dim)">
              Page {pagination.page} of {pagination.totalPages}
            </span>
            {pagination.hasMore && (
              <Link
                className="btn btn-ghost btn-sm"
                href={issueHref({ ...filters, page: pagination.page + 1 })}
              >
                Next
              </Link>
            )}
          </nav>
        )}
      </div>
    </div>
  );
}
