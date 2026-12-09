import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { IssuesBrowser } from "@/components/issues/issues-browser";
import {
  buildIssueSearchQuery,
  listProgramIssues,
  parseIssueSearchParams,
} from "@/lib/issues-server";

export const metadata: Metadata = {
  title: "Open Issues — Mergio",
  description:
    "Searchable list of open program issues across all tracked Mergio repositories.",
};

type Search = { [key: string]: string | string[] | undefined };

export default async function IssuesPage({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  const raw = await searchParams;
  const filters = parseIssueSearchParams(raw);
  const result = await listProgramIssues(filters);

  if (!result.season) {
    return (
      <section className="panel p-10 text-center">
        <h1 className="text-2xl font-semibold">Issues open with the season</h1>
        <p className="mt-3 mb-0 text-(color:--muted)">
          Come back once the active season and tracked repositories go live.
        </p>
      </section>
    );
  }

  // If the requested page exceeds the last page, redirect to the last valid page.
  if (
    result.pagination.totalPages > 0 &&
    filters.page &&
    filters.page > result.pagination.totalPages
  ) {
    redirect(`/issues${buildIssueSearchQuery({ ...filters, page: result.pagination.totalPages })}`);
  }

  return (
    <div className="w-full">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="font-mono text-xs tracking-widest text-(color:--ice) uppercase">
            {result.season.name}
          </p>
          <h1 className="mt-2 text-4xl leading-tight font-semibold tracking-tight sm:text-5xl">
            Open Issues
          </h1>
          <p className="mt-3 max-w-2xl text-lg text-(color:--muted)">
            Open program issues across all tracked repositories. Filter by difficulty, language, or
            project and open an issue on GitHub to start working.
          </p>
        </div>

        <Link className="btn btn-ghost btn-sm" href="/projects">
          Browse projects
        </Link>
      </div>

      <IssuesBrowser result={result} filters={filters} />
    </div>
  );
}
