import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import type { AuditRow } from "@/lib/audit";
import { auditNames } from "@/lib/audit-names";
import { ActivityList } from "@/components/ActivityList";
import { PageHeader } from "@/components/PageHeader";

export const metadata: Metadata = { title: "Activity log" };

export default async function Activity() {
  const { supabase } = await requireAdmin();
  const { data } = await supabase
    .from("audit_logs").select("id, action, table_name, record_id, created_at, actor:profiles(full_name)")
    .order("created_at", { ascending: false }).limit(300).returns<AuditRow[]>();
  const names = await auditNames(supabase, data ?? []);
  return (
    <>
      <PageHeader title="Activity log" subtitle="Last 300 actions: who did what, and when" back="/admin/settings" />
      <div className="card"><ActivityList rows={data ?? []} names={names} /></div>
    </>
  );
}
