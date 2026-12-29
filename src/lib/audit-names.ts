import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { AuditRow } from "./audit";

const NAMED: Record<string, { columns: string; name: (x: Record<string, string>) => string }> = {
  households: { columns: "id, house_name, house_number", name: (x) => (x.house_number ? `${x.house_name} (No. ${x.house_number})` : x.house_name) },
  members: { columns: "id, full_name", name: (x) => x.full_name },
  profiles: { columns: "id, full_name", name: (x) => x.full_name },
  announcements: { columns: "id, title", name: (x) => x.title },
  events: { columns: "id, title", name: (x) => x.title },
  complaints: { columns: "id, title", name: (x) => x.title },
  emergency_contacts: { columns: "id, name", name: (x) => x.name },
};

/** Turn record ids in the log into readable names (houses, members, people). Asks only the tables in these rows. */
export async function auditNames(supabase: SupabaseClient, rows: AuditRow[]) {
  const idsOf = new Map<string, Set<string>>();
  for (const r of rows) {
    if (!r.record_id || !NAMED[r.table_name]) continue;
    idsOf.set(r.table_name, (idsOf.get(r.table_name) ?? new Set()).add(r.record_id));
  }
  const names: Record<string, string> = {};
  await Promise.all([...idsOf].map(async ([table, ids]) => {
    const { data } = await supabase.from(table).select(NAMED[table].columns).in("id", [...ids]);
    for (const x of (data ?? []) as unknown as Record<string, string>[]) names[x.id] = NAMED[table].name(x);
  }));
  return names;
}
