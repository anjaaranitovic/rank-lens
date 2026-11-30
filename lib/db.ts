import { getSupabase, isSupabaseConfigured } from "./supabase";
import type { Audit, AuditCore, RecentAudit, Summary } from "./types";

export { isSupabaseConfigured };

export async function saveAudit(core: AuditCore, summary: Summary): Promise<Audit> {
  const { data, error } = await getSupabase()
    .from("audits")
    .insert({ ...core, summary })
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return data as Audit;
}

export async function getAudit(id: string): Promise<Audit | null> {
  const { data, error } = await getSupabase().from("audits").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return (data as Audit | null) ?? null;
}

export async function recentAudits(limit = 8): Promise<RecentAudit[]> {
  if (!isSupabaseConfigured()) return [];
  const { data, error } = await getSupabase()
    .from("audits")
    .select("id, created_at, host, final_url, score")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return (data ?? []) as RecentAudit[];
}

export async function auditsInLast24h(): Promise<number> {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { count, error } = await getSupabase().from("audits").select("id", { count: "exact", head: true }).gte("created_at", since);
  if (error) throw new Error(error.message);
  return count ?? 0;
}
