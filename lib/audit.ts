import * as cheerio from "cheerio";
import { AuditError, fetchTextFile, safeFetch, type FetchedPage } from "./fetch-page";
import { CATEGORIES, CATEGORY_META, type AuditCore, type Category, type Check, type CheckStatus } from "./types";

type $ = cheerio.CheerioAPI;

const AI_BOTS = ["GPTBot", "ClaudeBot", "PerplexityBot", "Google-Extended"];
const IDENTITY_TYPES = ["Organization", "LocalBusiness", "Person", "WebSite", "Corporation", "ProfessionalService", "Store", "Restaurant"];
const ANSWER_TYPES = ["FAQPage", "HowTo", "QAPage", "Article", "BlogPosting", "NewsArticle", "Product", "Service"];

export function normalizeUrl(input: string): string {
  const raw = input.trim();
  try {
    const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    if (!url.hostname.includes(".")) throw new Error();
    url.hash = "";
    return url.toString();
  } catch {
    throw new AuditError("Enter a valid website address, like example.com");
  }
}

function check(category: Category, id: string, label: string, status: CheckStatus, detail: string, fix?: string): Check {
  return { id, category, label, status, detail, ...(status !== "pass" && fix ? { fix } : {}) };
}

function metaContent($: $, key: string): string {
  let value = "";
  $("meta").each((_, el) => {
    const name = ($(el).attr("name") ?? $(el).attr("property") ?? "").toLowerCase();
    if (!value && name === key) value = ($(el).attr("content") ?? "").trim();
  });
  return value;
}

function jsonLdTypes($: $): string[] {
  const types = new Set<string>();
  const collect = (node: unknown): void => {
    if (Array.isArray(node)) return node.forEach(collect);
    if (!node || typeof node !== "object") return;
    const o = node as Record<string, unknown>;
    const t = o["@type"];
    if (typeof t === "string") types.add(t);
    if (Array.isArray(t)) t.forEach((x) => typeof x === "string" && types.add(x));
    collect(o["@graph"]);
    collect(o.mainEntity);
  };
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      collect(JSON.parse($(el).text()));
    } catch {
      /* invalid JSON-LD is ignored */
    }
  });
  return [...types];
}

/** Which AI crawlers are blocked from the whole site by robots.txt. */
function blockedAiBots(robots: string | null): string[] {
  if (!robots) return [];
  const groups: { agents: string[]; blocksRoot: boolean; hasRules: boolean }[] = [];
  let current: (typeof groups)[number] | null = null;

  for (const line of robots.split(/\r?\n/)) {
    const [rawKey, ...rest] = line.replace(/#.*/, "").split(":");
    const key = rawKey?.trim().toLowerCase();
    const value = rest.join(":").trim();
    if (!key) continue;

    if (key === "user-agent") {
      if (!current || current.hasRules) {
        current = { agents: [], blocksRoot: false, hasRules: false };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
    } else if (current && (key === "disallow" || key === "allow")) {
      current.hasRules = true;
      if (key === "disallow" && value === "/") current.blocksRoot = true;
    }
  }

  return AI_BOTS.filter((bot) => {
    const group = groups.find((g) => g.agents.includes(bot.toLowerCase())) ?? groups.find((g) => g.agents.includes("*"));
    return group?.blocksRoot ?? false;
  });
}

function seoChecks($: $, page: FetchedPage): Check[] {
  const out: Check[] = [];
  const c = (id: string, label: string, status: CheckStatus, detail: string, fix?: string) =>
    out.push(check("seo", id, label, status, detail, fix));

  const title = $("title").first().text().trim();
  if (!title) c("title", "Page title", "fail", "No <title> tag found.", "Add a unique, descriptive title of 30–60 characters.");
  else if (title.length < 30 || title.length > 60)
    c("title", "Page title", "warn", `"${title}" is ${title.length} characters.`, "Aim for 30–60 characters so it isn't cut off in search results.");
  else c("title", "Page title", "pass", `"${title}" (${title.length} characters).`);

  const desc = metaContent($, "description");
  if (!desc) c("description", "Meta description", "fail", "No meta description.", "Write a 70–160 character summary that makes people want to click.");
  else if (desc.length < 70 || desc.length > 160)
    c("description", "Meta description", "warn", `${desc.length} characters long.`, "Keep it between 70 and 160 characters.");
  else c("description", "Meta description", "pass", `${desc.length} characters.`);

  const h1s = $("h1");
  if (h1s.length === 0) c("h1", "Main heading (H1)", "fail", "No H1 on the page.", "Add one H1 that states what the page is about.");
  else if (h1s.length > 1) c("h1", "Main heading (H1)", "warn", `${h1s.length} H1 headings found.`, "Use a single H1 and H2–H3 for sections.");
  else c("h1", "Main heading (H1)", "pass", `"${h1s.first().text().trim().slice(0, 80)}"`);

  const h2 = $("h2").length;
  c("structure", "Section headings", h2 > 0 ? "pass" : "warn", h2 > 0 ? `${h2} H2 headings.` : "No H2 headings.", "Break content into sections with H2 headings.");

  const canonical = $('link[rel="canonical"]').attr("href");
  c("canonical", "Canonical URL", canonical ? "pass" : "warn", canonical ? canonical : "No canonical link.", "Add <link rel=\"canonical\"> to avoid duplicate-content issues.");

  const lang = $("html").attr("lang");
  c("lang", "Language attribute", lang ? "pass" : "warn", lang ? `lang="${lang}"` : "<html> has no lang attribute.", "Set <html lang=\"en\"> (or your language).");

  const viewport = metaContent($, "viewport");
  c("viewport", "Mobile viewport", viewport ? "pass" : "fail", viewport ? "Viewport meta tag present." : "No viewport meta tag.", "Add <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">.");

  const imgs = $("img");
  const noAlt = imgs.filter((_, el) => $(el).attr("alt") === undefined).length;
  const ratio = imgs.length ? noAlt / imgs.length : 0;
  c(
    "alt",
    "Image alt text",
    ratio === 0 ? "pass" : ratio <= 0.2 ? "warn" : "fail",
    imgs.length === 0 ? "No images on the page." : `${noAlt} of ${imgs.length} images have no alt attribute.`,
    "Describe every meaningful image with alt text (use alt=\"\" for decorative ones).",
  );

  const robotsMeta = `${metaContent($, "robots")} ${page.headers.get("x-robots-tag") ?? ""}`.toLowerCase();
  const noindex = robotsMeta.includes("noindex");
  c("indexable", "Indexable", noindex ? "fail" : "pass", noindex ? "Page is marked noindex." : "Search engines are allowed to index this page.", "Remove noindex if this page should appear in search.");

  return out;
}

function socialChecks($: $): Check[] {
  const rows: [string, string, string][] = [
    ["og:title", "Open Graph title", "Add og:title so shared links have a proper headline."],
    ["og:description", "Open Graph description", "Add og:description for the text under shared links."],
    ["og:image", "Share image", "Add og:image (1200×630) so links show a preview image."],
    ["twitter:card", "X / Twitter card", "Add <meta name=\"twitter:card\" content=\"summary_large_image\">."],
  ];
  return rows.map(([key, label, fix]) => {
    const v = metaContent($, key);
    return check("social", key.replace(":", "-"), label, v ? "pass" : "warn", v ? v.slice(0, 100) : `No ${key} tag.`, fix);
  });
}

function aeoChecks($: $, robots: string | null, llms: string | null): Check[] {
  const out: Check[] = [];
  const types = jsonLdTypes($);

  out.push(
    check(
      "aeo",
      "schema",
      "Structured data (JSON-LD)",
      types.length ? "pass" : "fail",
      types.length ? `Found: ${types.join(", ")}` : "No JSON-LD structured data.",
      "Add schema.org JSON-LD so search and AI engines understand who you are and what you offer.",
    ),
  );

  const identity = types.filter((t) => IDENTITY_TYPES.includes(t));
  out.push(
    check("aeo", "identity", "Entity schema", identity.length ? "pass" : "warn", identity.length ? identity.join(", ") : "No Organization, Person or LocalBusiness schema.", "Describe the business or person behind the site with Organization / Person / LocalBusiness schema."),
  );

  const answers = types.filter((t) => ANSWER_TYPES.includes(t));
  out.push(
    check("aeo", "answer-schema", "Answer-ready schema", answers.length ? "pass" : "warn", answers.length ? answers.join(", ") : "No FAQ, HowTo, Article or Product schema.", "Add FAQPage (or Article / Product) schema — answer engines quote these directly."),
  );

  out.push(
    check("aeo", "llms", "llms.txt", llms ? "pass" : "warn", llms ? "llms.txt found." : "No /llms.txt file.", "Add /llms.txt: a short markdown guide to your site for AI assistants."),
  );

  const blocked = blockedAiBots(robots);
  out.push(
    check(
      "aeo",
      "ai-crawlers",
      "AI crawler access",
      blocked.length ? "warn" : "pass",
      blocked.length ? `Blocked in robots.txt: ${blocked.join(", ")}` : "GPTBot, ClaudeBot, PerplexityBot and Google-Extended aren't blocked.",
      "If you want to be cited by AI assistants, allow their crawlers in robots.txt.",
    ),
  );

  const questions = $("h2, h3").filter((_, el) => $(el).text().trim().endsWith("?")).length;
  out.push(
    check("aeo", "questions", "Question-style headings", questions ? "pass" : "warn", questions ? `${questions} headings phrased as questions.` : "No headings phrased as questions.", "Add a few headings that match real questions (\"How much does X cost?\") with short, direct answers."),
  );

  const text = $("body").clone().find("script, style, noscript, svg, template").remove().end().text();
  const words = text.split(/\s+/).filter(Boolean).length;
  out.push(
    check("aeo", "depth", "Content depth", words >= 300 ? "pass" : words >= 100 ? "warn" : "fail", `About ${words} words of visible text.`, "Answer engines need substance: aim for 300+ words that explain what you do, for whom and how."),
  );

  return out;
}

function technicalChecks(page: FetchedPage, robots: string | null, hasSitemap: boolean): Check[] {
  const kb = Math.round(page.bytes / 1024);
  const https = page.finalUrl.startsWith("https://");
  return [
    check("technical", "https", "HTTPS", https ? "pass" : "fail", https ? "Served over HTTPS." : "Page is served over plain HTTP.", "Enable HTTPS (most hosts offer free certificates)."),
    check("technical", "status", "HTTP status", page.status === 200 ? "pass" : "fail", `Responded with ${page.status}.`, "The page should return 200 OK."),
    check(
      "technical",
      "speed",
      "Server response",
      page.ms < 800 ? "pass" : page.ms < 2000 ? "warn" : "fail",
      `${page.ms} ms to fetch the HTML (from our server).`,
      "Use caching or a CDN and reduce server work before the first byte.",
    ),
    check(
      "technical",
      "size",
      "HTML size",
      page.truncated || kb >= 1500 ? "fail" : kb >= 500 ? "warn" : "pass",
      page.truncated ? "Over 3 MB of HTML." : `${kb} KB of HTML.`,
      "Trim inline scripts, styles and embedded data from the HTML.",
    ),
    check("technical", "robots", "robots.txt", robots ? "pass" : "warn", robots ? "robots.txt found." : "No /robots.txt.", "Add a robots.txt with a Sitemap: line."),
    check("technical", "sitemap", "XML sitemap", hasSitemap ? "pass" : "warn", hasSitemap ? "Sitemap found." : "No sitemap found.", "Publish /sitemap.xml and reference it in robots.txt."),
  ];
}

function scoreOf(checks: Check[]): number {
  if (!checks.length) return 100;
  const points = checks.reduce((n, c) => n + (c.status === "pass" ? 1 : c.status === "warn" ? 0.5 : 0), 0);
  return Math.round((points / checks.length) * 100);
}

export async function runAudit(input: string): Promise<AuditCore> {
  const url = normalizeUrl(input);
  const page = await safeFetch(url);

  const contentType = page.headers.get("content-type") ?? "";
  if (!contentType.includes("html") && !/<html/i.test(page.body.slice(0, 3000))) {
    throw new AuditError("That address didn't return a web page.");
  }

  const origin = new URL(page.finalUrl).origin;
  const [robots, sitemapFile, llms] = await Promise.all([
    fetchTextFile(`${origin}/robots.txt`),
    fetchTextFile(`${origin}/sitemap.xml`),
    fetchTextFile(`${origin}/llms.txt`),
  ]);
  const hasSitemap = Boolean(sitemapFile) || /^\s*sitemap:/im.test(robots ?? "");

  const $ = cheerio.load(page.body);
  const checks = [...seoChecks($, page), ...aeoChecks($, robots, llms), ...technicalChecks(page, robots, hasSitemap), ...socialChecks($)];

  const categories = Object.fromEntries(CATEGORIES.map((cat) => [cat, scoreOf(checks.filter((c) => c.category === cat))])) as Record<Category, number>;
  const score = Math.round(CATEGORIES.reduce((n, cat) => n + categories[cat] * CATEGORY_META[cat].weight, 0));

  return { url, final_url: page.finalUrl, host: new URL(page.finalUrl).host, score, categories, checks, fetch_ms: page.ms };
}
