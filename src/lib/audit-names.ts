import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { AuditRow } from "./audit";

/** Turn record ids in the log into readable names (houses, members, people) */
export async function auditNames(supabase: SupabaseClient, rows: AuditRow[]) {
  const ids = [...new Set(rows.map((r) => r.record_id).filter(Boolean))] as string[];
  const names: Record<string, string> = {};
  if (ids.length === 0) return names;
  const [h, m, p, a, e, c, k] = await Promise.all([
    supabase.from("households").select("id, house_name, house_number").in("id", ids),
    supabase.from("members").select("id, full_name").in("id", ids),
    supabase.from("profiles").select("id, full_name").in("id", ids),
    supabase.from("announcements").select("id, title").in("id", ids),
    supabase.from("events").select("id, title").in("id", ids),
    supabase.from("complaints").select("id, title").in("id", ids),
    supabase.from("emergency_contacts").select("id, name").in("id", ids),
  ]);
  a.data?.forEach((x) => (names[x.id] = x.title));
  e.data?.forEach((x) => (names[x.id] = x.title));
  c.data?.forEach((x) => (names[x.id] = x.title));
  k.data?.forEach((x) => (names[x.id] = x.name));
  h.data?.forEach((x) => (names[x.id] = x.house_number ? `${x.house_name} (No. ${x.house_number})` : x.house_name));
  m.data?.forEach((x) => (names[x.id] = x.full_name));
  p.data?.forEach((x) => (names[x.id] = x.full_name));
  return names;
}
