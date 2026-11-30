import { CATEGORIES, CATEGORY_META, type AuditCore, type Fix, type Summary } from "./types";

// The summary is the only part that uses AI. Without an API key (or if the
// call fails) a rule-based summary is used instead — the checks are the same.

const MODEL = process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5";

function headlineFor(score: number): string {
  if (score >= 85) return "Strong foundation — a few refinements left.";
  if (score >= 65) return "Solid base with some clear wins available.";
  if (score >= 45) return "Several issues are holding this site back.";
  return "This site needs foundational SEO and AEO work.";
}

export function rulesSummary(audit: AuditCore): Summary {
  const issues = audit.checks
    .filter((c) => c.status !== "pass")
    .sort(
      (a, b) =>
        (a.status === "fail" ? 0 : 1) - (b.status === "fail" ? 0 : 1) ||
        CATEGORY_META[b.category].weight - CATEGORY_META[a.category].weight,
    );

  const fixes: Fix[] = issues.slice(0, 5).map((c) => ({ title: c.label, why: c.detail, how: c.fix ?? "" }));
  const fails = issues.filter((c) => c.status === "fail").length;
  const warns = issues.length - fails;

  return {
    headline: `${headlineFor(audit.score)} ${fails} critical issue${fails === 1 ? "" : "s"}, ${warns} improvement${warns === 1 ? "" : "s"}.`,
    fixes,
    source: "rules",
  };
}

const SUMMARY_TOOL = {
  name: "write_audit_summary",
  description: "Return the prioritized summary of the website audit.",
  input_schema: {
    type: "object",
    properties: {
      headline: { type: "string", description: "One or two sentences on the site's overall state. Plain English, no jargon." },
      fixes: {
        type: "array",
        description: "3–5 highest-impact fixes, most important first.",
        items: {
          type: "object",
          properties: {
            title: { type: "string", description: "Short imperative title." },
            why: { type: "string", description: "Why it matters for search or AI answer engines, specific to this site." },
            how: { type: "string", description: "Concrete next step." },
          },
          required: ["title", "why", "how"],
        },
      },
    },
    required: ["headline", "fixes"],
  },
} as const;

async function claudeSummary(audit: AuditCore, apiKey: string): Promise<Summary> {
  const issues = audit.checks
    .filter((c) => c.status !== "pass")
    .map((c) => `- [${c.status.toUpperCase()}] ${CATEGORY_META[c.category].label} · ${c.label}: ${c.detail}`)
    .join("\n");
  const scores = CATEGORIES.map((c) => `${CATEGORY_META[c].label}: ${audit.categories[c]}/100`).join(", ");

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 1200,
      system:
        "You are a senior SEO and AEO (answer engine optimization) consultant. Summarize automated audit results for a small-business owner: prioritize by real impact, be specific to the findings, avoid jargon. Always answer by calling the write_audit_summary tool.",
      tools: [SUMMARY_TOOL],
      tool_choice: { type: "tool", name: SUMMARY_TOOL.name },
      messages: [
        {
          role: "user",
          content: `Site: ${audit.final_url}\nOverall score: ${audit.score}/100\nCategory scores: ${scores}\n\nIssues found:\n${issues || "None — every check passed."}`,
        },
      ],
    }),
    cache: "no-store",
  });

  if (!res.ok) throw new Error(`Claude API error ${res.status}`);
  const data = (await res.json()) as { content?: Array<{ type: string; name?: string; input?: unknown }> };
  const input = data.content?.find((b) => b.type === "tool_use" && b.name === SUMMARY_TOOL.name)?.input as
    | { headline?: unknown; fixes?: unknown }
    | undefined;
  if (!input || typeof input.headline !== "string" || !Array.isArray(input.fixes)) throw new Error("Claude returned no summary.");

  const fixes = input.fixes
    .map((f) => f as Record<string, unknown>)
    .filter((f) => typeof f.title === "string")
    .slice(0, 5)
    .map((f) => ({ title: String(f.title), why: String(f.why ?? ""), how: String(f.how ?? "") }));

  return { headline: input.headline.slice(0, 400), fixes, source: "claude" };
}

export async function buildSummary(audit: AuditCore): Promise<Summary> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return rulesSummary(audit);
  try {
    return await claudeSummary(audit, key);
  } catch (err) {
    console.error("[summary] falling back to rules:", err);
    return rulesSummary(audit);
  }
}
