import Link from "next/link";

export default function SiteHeader() {
  return (
    <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-6 sm:px-6">
      <Link href="/" className="flex items-center gap-2.5">
        <svg viewBox="0 0 28 28" className="h-7 w-7" aria-hidden>
          <circle cx="12" cy="12" r="8.5" fill="none" stroke="#16181D" strokeWidth="2.5" />
          <path d="M18.5 18.5L25 25" stroke="#16181D" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M8 13.5l2.6 2.5L16 9.5" fill="none" stroke="#1F5F4A" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span className="text-lg font-semibold tracking-tight">RankLens</span>
      </Link>
      <span className="hidden rounded-full border border-line px-3 py-1 text-xs text-muted sm:inline">SEO · AEO · GEO auditor</span>
    </header>
  );
}
