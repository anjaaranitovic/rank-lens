import { NextResponse } from "next/server";
import { runAudit } from "@/lib/audit";
import { AuditError } from "@/lib/fetch-page";
import { buildSummary } from "@/lib/summary";
import { auditsInLast24h, isSupabaseConfigured, saveAudit } from "@/lib/db";
import type { Audit } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;

const error = (message: string, status: number) => NextResponse.json({ error: message }, { status });

export async function POST(req: Request) {
  let body: { url?: unknown };
  try {
    body = await req.json();
  } catch {
    return error("Invalid JSON body.", 400);
  }

  const url = typeof body.url === "string" ? body.url.trim() : "";
  if (!url || url.length > 2048) return error("Enter a website address.", 400);

  const saving = isSupabaseConfigured();

  // Abuse guard for the public demo.
  if (saving) {
    const limit = Number(process.env.DAILY_AUDIT_LIMIT ?? 100);
    const used = await auditsInLast24h().catch(() => 0);
    if (used >= limit) return error("Daily demo limit reached — try again tomorrow.", 429);
  }

  try {
    const core = await runAudit(url);
    const summary = await buildSummary(core);

    let audit: Audit = { ...core, summary, id: null, created_at: new Date().toISOString() };
    if (saving) {
      try {
        audit = await saveAudit(core, summary);
      } catch (err) {
        console.error("[audit] could not save:", err); // still return the report
      }
    }

    return NextResponse.json({ audit });
  } catch (err) {
    if (err instanceof AuditError) return error(err.message, 422);
    console.error("[audit]", err);
    return error("Something went wrong while auditing that site.", 500);
  }
}
