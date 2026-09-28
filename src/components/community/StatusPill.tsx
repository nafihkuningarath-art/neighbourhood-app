import { STATUS_LABEL, type ComplaintStatus } from "@/lib/types";

const STYLE: Record<ComplaintStatus, string> = {
  open: "bg-accent-100 text-accent-700",
  in_progress: "bg-sky-100 text-sky-800",
  resolved: "bg-emerald-100 text-emerald-800",
};

export function StatusPill({ status }: { status: ComplaintStatus }) {
  return <span className={`badge ${STYLE[status]}`}>{STATUS_LABEL[status]}</span>;
}
