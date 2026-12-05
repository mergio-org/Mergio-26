import Link from "next/link";
import { SkyShell } from "@/components/site/sky-shell";
import { getSession } from "@/lib/dal";

// Public program issues browser (F-09): shares the winter sky and dark/light theme toggle.
export default async function IssuesLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  return (
    <SkyShell
      wide
      nav={
        <nav aria-label="Issues" className="flex items-center gap-1 text-sm font-medium">
          <Link
            href="/projects"
            className="rounded-full px-3 py-1.5 text-(color:--muted) transition-colors hover:text-(color:--text)"
          >
            Projects
          </Link>
          <Link
            href="/issues"
            className="rounded-full px-3 py-1.5 text-(color:--text) transition-colors"
          >
            Issues
          </Link>
          <Link
            href="/leaderboard"
            className="rounded-full px-3 py-1.5 text-(color:--muted) transition-colors hover:text-(color:--text)"
          >
            Leaderboard
          </Link>
          <Link
            href={session ? "/dashboard" : "/register"}
            className="rounded-full px-3 py-1.5 text-(color:--muted) transition-colors hover:text-(color:--text)"
          >
            {session ? "Dashboard" : "Register"}
          </Link>
        </nav>
      }
    >
      {children}
    </SkyShell>
  );
}
