"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Audit } from "@/lib/types";
import Report from "./Report";
import CopyLink from "./CopyLink";

const STEPS = ["Fetching the page", "Reading robots.txt, sitemap & llms.txt", "Checking structured data", "Scoring & writing the summary"];

export default function AuditForm() {
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [audit, setAudit] = useState<Audit | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  // Cycle the status line while the request runs.
  useEffect(() => {
    if (!loading) return;
    setStep(0);
    const t = setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 1)), 1400);
    return () => clearInterval(t);
  }, [loading]);

  useEffect(() => {
    if (audit) resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [audit]);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!url.trim() || loading) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/audit", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const data = (await res.json().catch(() => ({}))) as { audit?: Audit; error?: string };
      if (!res.ok || !data.audit) throw new Error(data.error ?? `Request failed (${res.status})`);
      setAudit(data.audit);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <form onSubmit={onSubmit} className="flex flex-col gap-3 rounded-[2rem] border border-line bg-card p-2 shadow-[0_1px_0_rgba(0,0,0,0.03)] sm:flex-row">
        <label htmlFor="url" className="sr-only">
          Website address
        </label>
        <input
          id="url"
          type="text"
          inputMode="url"
          autoComplete="url"
          spellCheck={false}
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          disabled={loading}
          placeholder="yourwebsite.com"
          className="h-14 flex-1 rounded-[1.5rem] bg-transparent px-5 text-lg outline-none placeholder:text-muted/60 focus:bg-paper/60 disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={loading || !url.trim()}
          className="h-14 rounded-[1.5rem] bg-accent px-7 font-medium text-white transition hover:bg-[#184c3b] focus:outline-none focus-visible:ring-4 focus-visible:ring-accent/25 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? "Auditing…" : "Run free audit"}
        </button>
      </form>

      <div className="mt-3 min-h-6 px-2 text-sm" aria-live="polite">
        {loading && (
          <p className="text-muted">
            <span className="mr-2 inline-block h-2 w-2 animate-pulse rounded-full bg-accent align-middle" />
            {STEPS[step]}…
          </p>
        )}
        {error && <p className="text-fail">{error}</p>}
      </div>

      {audit && (
        <div ref={resultRef} className="mt-10 scroll-mt-6">
          {audit.id && (
            <div className="mb-4 flex flex-wrap items-center justify-end gap-2">
              <Link href={`/report/${audit.id}`} className="inline-flex h-10 items-center rounded-full px-4 text-sm font-medium underline-offset-4 hover:underline">
                Open full report page
              </Link>
              <CopyLink path={`/report/${audit.id}`} />
            </div>
          )}
          <Report audit={audit} />
        </div>
      )}
    </div>
  );
}
