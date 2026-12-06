import Link from "next/link";
import { AppShell } from "@/components/app/app-shell";
import { SkyShell } from "@/components/site/sky-shell";
import { getSession } from "@/lib/dal";

// Public program issues browser (F-09): uses AppShell when signed in and SkyShell otherwise.
export default async function IssuesLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (session) return <AppShell>{children}</AppShell>;
  return (
    <SkyShell
      wide
      nav={
        <nav
          aria-label="Issues"
          className="flex items-center gap-0.5 text-sm font-medium sm:gap-1"
        >
          <Link
            href="/projects"
            className="rounded-full px-2 py-1.5 sm:px-3 text-(color:--muted) transition-colors hover:text-(color:--text)"
          >
            Projects
          </Link>
          <Link
            href="/issues"
            className="rounded-full px-2 py-1.5 sm:px-3 text-(color:--text) transition-colors"
          >
            Issues
          </Link>
          <Link
            href="/leaderboard"
            className="rounded-full px-2 py-1.5 sm:px-3 text-(color:--muted) transition-colors hover:text-(color:--text)"
          >
            Leaderboard
          </Link>
          <Link
            href="/announcements"
            className="rounded-full px-2 py-1.5 sm:px-3 text-(color:--muted) transition-colors hover:text-(color:--text)"
          >
            Announcements
          </Link>
          <Link
            href="/register"
            className="rounded-full px-2 py-1.5 sm:px-3 text-(color:--muted) transition-colors hover:text-(color:--text)"
          >
            Register
          </Link>
        </nav>
      }
    >
      {children}
    </SkyShell>
  );
}
