import Link from "next/link";
import { ChevronLeft } from "lucide-react";

export function PageHeader({ title, back, subtitle, action }: {
  title: string; back?: string; subtitle?: string; action?: React.ReactNode;
}) {
  return (
    <header className="mb-5 flex items-start gap-3">
      {back && (
        <Link prefetch={false} href={back} className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-surface text-slate-700 ring-1 ring-slate-200 transition hover:-translate-x-0.5 hover:bg-slate-50 active:scale-90" aria-label="Back">
          <ChevronLeft className="size-5" />
        </Link>
      )}
      <div className="min-w-0 flex-1">
        <h1 className="text-[1.65rem] leading-tight font-bold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {action}
    </header>
  );
}

export function StatusBadge({ status, active }: { status: string; active: boolean }) {
  if (status === "approved" && !active) return <span className="badge bg-slate-200 text-slate-700">Turned off</span>;
  if (status === "approved") return <span className="badge bg-emerald-100 text-emerald-800">Approved</span>;
  if (status === "pending") return <span className="badge bg-accent-100 text-accent-700">Waiting</span>;
  return <span className="badge bg-red-100 text-red-800">Rejected</span>;
}
