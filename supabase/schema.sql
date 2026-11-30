-- RankLens — Supabase schema
-- Run once in Supabase: SQL Editor → New query → paste → Run.
-- Safe to run in the same project as InsideLaunch AI (it only adds a new table).

create table if not exists public.audits (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  url         text not null,
  final_url   text not null,
  host        text not null,
  score       integer not null check (score between 0 and 100),
  categories  jsonb not null,
  checks      jsonb not null,
  summary     jsonb not null,
  fetch_ms    integer
);

create index if not exists audits_created_at_idx on public.audits (created_at desc);

-- RLS on with no public policies: only the Next.js server (secret key) can read/write.
alter table public.audits enable row level security;
