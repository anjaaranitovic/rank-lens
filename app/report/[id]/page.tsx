import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import CopyLink from "@/components/CopyLink";
import Report from "@/components/Report";
import SiteHeader from "@/components/SiteHeader";
import { getAudit, isSupabaseConfigured } from "@/lib/db";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function load(id: string) {
  if (!UUID.test(id) || !isSupabaseConfigured()) return null;
  return getAudit(id).catch(() => null);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const audit = await load((await params).id);
  return audit
    ? { title: `${audit.host} scored ${audit.score}/100 — RankLens`, description: audit.summary.headline }
    : { title: "Report not found — RankLens" };
}

export default async function ReportPage({ params }: Props) {
  const { id } = await params;
  const audit = await load(id);
  if (!audit) notFound();

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-4 pb-24 sm:px-6">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <Link href="/" className="text-sm font-medium underline-offset-4 hover:underline">
            ← Audit another site
          </Link>
          <CopyLink path={`/report/${audit.id}`} />
        </div>
        <Report audit={audit} />
      </main>
    </>
  );
}
