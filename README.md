# RankLens — SEO & AEO Website Auditor

**[Live demo →](https://rank-lens-drab.vercel.app/)**

![rank-lens screenshot](rank-lens.jpg)

Enter any URL and get a scored report across **SEO**, **AEO / GEO** (how ready a site is for AI answer
engines), **technical health** and **social previews**, plus a prioritized "what to fix first" list.
Every report is saved and gets a shareable link.

**Stack:** Next.js 15 (App Router, Server Components, Route Handlers, dynamic routes) · TypeScript · Tailwind CSS · Cheerio · Supabase (Postgres + RLS) · Anthropic Claude API (optional) · Vercel

## How it works

1. `POST /api/audit` validates the URL and fetches the page **server-side** (`lib/fetch-page.ts`).
2. In parallel it fetches `robots.txt`, `sitemap.xml` and `llms.txt`.
3. The HTML is parsed with **Cheerio** and run through 25 checks (`lib/audit.ts`).
4. Scores are weighted per category: SEO 35%, AEO 30%, Technical 20%, Social 15%.
5. A summary is written by **Claude** (forced tool use → structured JSON) or, without an API key, by a rule-based prioritizer (`lib/summary.ts`).
6. The report is saved to **Supabase** and served at `/report/[id]`.

## Highlights

- **SSRF protection:** only public http(s) hosts. DNS is resolved and private, loopback and link-local ranges are blocked. Redirects are followed manually and re-checked on every hop, with a 10 s timeout and a 3 MB size cap.
- **AEO / GEO checks:** JSON-LD types (including `@graph`), entity and answer-ready schema, `llms.txt`, robots.txt rules for GPTBot / ClaudeBot / PerplexityBot / Google-Extended, question-style headings and content depth.
- **Graceful degradation:** works without Supabase (reports aren't saved) and without Claude (rule-based summary). A Claude error falls back to the rule-based summary.
- **Abuse guard:** daily audit limit for the public demo.
- **RLS** on the `audits` table with no public policies, so only the server can read or write.

## Setup

1. In Supabase → SQL Editor, run `supabase/schema.sql`.
2. Copy `.env.example` to `.env.local` and fill it in.
3. `npm install` → `npm run dev` → http://localhost:3000

## Deploy

`npx vercel --prod`, add the env variables in Vercel → Settings → Environment Variables, then deploy again.

## Built with AI

Built with Claude as an AI pair-programmer: product direction, UI design and review by me; code drafted and
iterated with Claude.
