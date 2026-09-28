import { auditLabel, type AuditRow } from "@/lib/audit";
import { showDateTime } from "@/lib/format";

export function ActivityList({ rows, names }: { rows: AuditRow[]; names: Record<string, string> }) {
  if (rows.length === 0) return <p className="text-sm text-slate-500">No activity yet.</p>;
  return (
    <ul className="divide-y divide-slate-100">
      {rows.map((r) => (
        <li key={r.id} className="py-2.5 text-sm">
          <p>
            <b>{r.actor?.full_name ?? "Someone"}</b> · {auditLabel(r.action, r.table_name)}
            {r.record_id && names[r.record_id] ? <span className="text-slate-600"> — {names[r.record_id]}</span> : null}
          </p>
          <p className="text-xs text-slate-500">{showDateTime(r.created_at)}</p>
        </li>
      ))}
    </ul>
  );
}
