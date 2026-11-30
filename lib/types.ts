export type CheckStatus = "pass" | "warn" | "fail";
export type Category = "seo" | "aeo" | "technical" | "social";

export const CATEGORIES: Category[] = ["seo", "aeo", "technical", "social"];

export const CATEGORY_META: Record<Category, { label: string; weight: number; blurb: string }> = {
  seo: { label: "SEO", weight: 0.35, blurb: "Titles, meta, headings, indexability" },
  aeo: { label: "AEO / GEO", weight: 0.3, blurb: "Structured data, AI crawlers, answer-ready content" },
  technical: { label: "Technical", weight: 0.2, blurb: "HTTPS, speed, size, robots & sitemap" },
  social: { label: "Social", weight: 0.15, blurb: "Open Graph & share previews" },
};

export interface Check {
  id: string;
  category: Category;
  label: string;
  status: CheckStatus;
  detail: string;
  fix?: string;
}

export interface Fix {
  title: string;
  why: string;
  how: string;
}

export interface Summary {
  headline: string;
  fixes: Fix[];
  source: "claude" | "rules";
}

/** The audit before it gets a summary and an id. */
export interface AuditCore {
  url: string;
  final_url: string;
  host: string;
  score: number;
  categories: Record<Category, number>;
  checks: Check[];
  fetch_ms: number;
}

export interface Audit extends AuditCore {
  id: string | null; // null when Supabase isn't configured (not saved)
  created_at: string;
  summary: Summary;
}

export interface RecentAudit {
  id: string;
  created_at: string;
  host: string;
  final_url: string;
  score: number;
}
