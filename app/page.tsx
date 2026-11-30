import Link from "next/link";
import AuditForm from "@/components/AuditForm";
import SiteHeader from "@/components/SiteHeader";
import { scoreColor } from "@/components/ScoreRing";
import { recentAudits } from "@/lib/db";
import { CATEGORIES, CATEGORY_META } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function Home() {
  const recent = await recentAudits().catch(() => []);

  return (
    <>
      <SiteHeader />

      <main className="mx-auto max-w-6xl px-4 pb-24 sm:px-6">
        <section className="pt-10 sm:pt-16">
          <p className="text-sm font-medium text-accent">Free website audit</p>
          <h1 className="mt-3 max-w-4xl font-serif text-5xl leading-[1.02] tracking-tight sm:text-7xl">
            See your site the way Google — and AI answer engines — do.
          </h1>
          <p className="mt-5 max-w-2xl text-lg text-muted">
            RankLens checks SEO basics, structured data, AI crawler access and share previews, then tells you what to fix first.
          </p>
          <div className="mt-10 max-w-3xl">
            <AuditForm />
          </div>
        </section>

        <section className="mt-24" aria-labelledby="what-title">
          <h2 id="what-title" className="font-serif text-3xl">
            What gets checked
          </h2>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {CATEGORIES.map((cat) => (
              <div key={cat} className="rounded-3xl border border-line bg-card p-6">
                <p className="font-medium">{CATEGORY_META[cat].label}</p>
                <p className="mt-1 text-sm text-muted">{CATEGORY_META[cat].blurb}</p>
              </div>
            ))}
          </div>
        </section>

        {recent.length > 0 && (
          <section className="mt-16" aria-labelledby="recent-title">
            <h2 id="recent-title" className="font-serif text-3xl">
              Recent audits
            </h2>
            <ul className="mt-6 divide-y divide-line overflow-hidden rounded-3xl border border-line bg-card">
              {recent.map((a) => (
                <li key={a.id}>
                  <Link href={`/report/${a.id}`} className="flex items-center justify-between gap-4 px-6 py-4 transition hover:bg-paper">
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{a.host}</span>
                      <span className="block truncate font-mono text-xs text-muted">{a.final_url}</span>
                    </span>
                    <span className={`font-serif text-3xl ${scoreColor(a.score)}`}>{a.score}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>

      <footer className="border-t border-line py-8 text-center text-sm text-muted">
        Built with Next.js, Supabase and Claude · Checks run live on each request
      </footer>
    </>
  );
}
