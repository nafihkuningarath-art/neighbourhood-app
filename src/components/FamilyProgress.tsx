import Link from "next/link";
import { ChevronRight, Users } from "lucide-react";

/** "3 of 5 members added" with a bar. Used on My family, the dashboard and the admin pages. */
export function FamilyProgress({ added, total, className = "" }: { added: number; total: number | null; className?: string }) {
  if (!total) return null;
  const pct = Math.min(100, Math.round((added / total) * 100));
  const done = added >= total;
  return (
    <div className={className}>
      <div className="mb-1.5 flex items-center justify-between text-sm">
        <span className="font-semibold">{added > total ? `${added} members added` : `${added} of ${total} members added`}</span>
        <span className={done ? "font-semibold text-emerald-700" : "text-slate-500"}>{done ? "Complete ✓" : `${total - added} to go`}</span>
      </div>
      <div className="h-2.5 overflow-hidden rounded-full bg-slate-200" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={Math.min(added, total)}>
        <div className={`h-full rounded-full transition-all ${done ? "bg-emerald-500" : "bg-accent-500"}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

/** The orange reminder card: shown until every family member is added (or the family size is filled in) */
export function FamilyReminder({ added, total }: { added: number; total: number | null }) {
  if (total && added >= total) return null;
  const left = total ? total - added : 0;
  return (
    <Link prefetch={false} href={total ? "/home/members/new" : "/home/household"} className="card flex items-center gap-3 border-accent-200 bg-accent-50 hover:border-accent-500">
      <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-accent-100 text-accent-700"><Users className="size-5" /></span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{total ? `${left} ${left === 1 ? "member is" : "members are"} still to add` : "How many people are in your family?"}</p>
        <p className="text-sm text-slate-600">
          {total ? `${added} of ${total} added. Tap to add the next one.` : "Tell us the number, then add everyone. It takes a minute."}
        </p>
      </div>
      <ChevronRight className="size-5 shrink-0 text-slate-400" />
    </Link>
  );
}
