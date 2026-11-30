import { CATEGORIES, CATEGORY_META, type Audit, type Check, type CheckStatus } from "@/lib/types";
import ScoreRing, { scoreColor } from "./ScoreRing";

const STATUS: Record<CheckStatus, { label: string; dot: string; text: string }> = {
  pass: { label: "Pass", dot: "bg-pass", text: "text-pass" },
  warn: { label: "Improve", dot: "bg-warn", text: "text-warn" },
  fail: { label: "Fix", dot: "bg-fail", text: "text-fail" },
};

const dateFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" });

function CheckRow({ c }: { c: Check }) {
  const s = STATUS[c.status];
  return (
    <li className="grid grid-cols-[auto_1fr] gap-x-3 border-t border-line py-3.5 first:border-t-0 sm:grid-cols-[auto_1fr_auto]">
      <span className={`mt-1.5 h-2.5 w-2.5 rounded-full ${s.dot}`} aria-hidden />
      <div className="min-w-0">
        <p className="font-medium">{c.label}</p>
        <p className="mt-0.5 break-words text-sm text-muted">{c.detail}</p>
        {c.fix && <p className="mt-1.5 text-sm text-ink">→ {c.fix}</p>}
      </div>
      <span className={`col-start-2 mt-1 text-xs font-semibold uppercase tracking-wider sm:col-start-3 sm:mt-0.5 ${s.text}`}>{s.label}</span>
    </li>
  );
}

export default function Report({ audit }: { audit: Audit }) {
  const counts = { pass: 0, warn: 0, fail: 0 };
  audit.checks.forEach((c) => counts[c.status]++);

  return (
    <article className="animate-rise space-y-6">
      {/* Score header */}
      <section className="rounded-3xl border border-line bg-card p-6 sm:p-8">
        <div className="flex flex-col gap-8 md:flex-row md:items-center">
          <ScoreRing score={audit.score} />
          <div className="min-w-0 flex-1">
            <p className="text-xs uppercase tracking-[0.14em] text-muted">Audit report</p>
            <h2 className="mt-1 break-all font-serif text-4xl leading-tight">{audit.host}</h2>
            <p className="mt-1 break-all font-mono text-xs text-muted">
              {audit.final_url} · {dateFmt.format(new Date(audit.created_at))} UTC · fetched in {audit.fetch_ms} ms
            </p>
            <p className="mt-3 text-sm text-muted">
              <span className="text-pass">{counts.pass} passed</span> · <span className="text-warn">{counts.warn} to improve</span> ·{" "}
              <span className="text-fail">{counts.fail} to fix</span>
            </p>
          </div>
        </div>

        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {CATEGORIES.map((cat) => {
            const v = audit.categories[cat];
            return (
              <div key={cat}>
                <div className="flex items-baseline justify-between">
                  <span className="text-sm font-medium">{CATEGORY_META[cat].label}</span>
                  <span className={`font-mono text-sm ${scoreColor(v)}`}>{v}</span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line">
                  <div className={`h-full rounded-full bg-current ${scoreColor(v)}`} style={{ width: `${v}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Summary */}
      <section className="rounded-3xl border border-line bg-ink p-6 text-paper sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-serif text-3xl">What to fix first</h3>
          <span className="rounded-full border border-white/20 px-3 py-1 text-xs text-white/70">
            {audit.summary.source === "claude" ? "Summary written by Claude" : "Rule-based summary · AI summary when Claude is connected"}
          </span>
        </div>
        <p className="mt-3 max-w-2xl text-white/80">{audit.summary.headline}</p>

        {audit.summary.fixes.length > 0 ? (
          <ol className="mt-6 space-y-4">
            {audit.summary.fixes.map((f, i) => (
              <li key={i} className="grid grid-cols-[2rem_1fr] gap-3">
                <span className="font-serif text-2xl leading-none text-white/40">{i + 1}</span>
                <div>
                  <p className="font-medium">{f.title}</p>
                  {f.why && <p className="mt-0.5 text-sm text-white/65">{f.why}</p>}
                  {f.how && <p className="mt-1 text-sm text-white/90">→ {f.how}</p>}
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-6 text-white/80">Every check passed. Nice work.</p>
        )}
      </section>

      {/* Checks by category */}
      <section className="grid gap-6 lg:grid-cols-2">
        {CATEGORIES.map((cat) => {
          const list = audit.checks.filter((c) => c.category === cat);
          return (
            <div key={cat} className="rounded-3xl border border-line bg-card p-6">
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="font-serif text-2xl">{CATEGORY_META[cat].label}</h3>
                <span className={`font-mono text-sm ${scoreColor(audit.categories[cat])}`}>{audit.categories[cat]}/100</span>
              </div>
              <p className="text-sm text-muted">{CATEGORY_META[cat].blurb}</p>
              <ul className="mt-4">
                {list.map((c) => (
                  <CheckRow key={c.id} c={c} />
                ))}
              </ul>
            </div>
          );
        })}
      </section>
    </article>
  );
}
