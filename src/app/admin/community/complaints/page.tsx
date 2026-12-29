import type { Metadata } from "next";
import Link from "next/link";
import { Phone } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { showDateTime, showMobile } from "@/lib/format";
import { COMPLAINT_STATUSES, STATUS_LABEL, type Complaint, type ComplaintStatus } from "@/lib/types";
import { PageHeader } from "@/components/PageHeader";
import { WhatsAppButton } from "@/components/WhatsAppButton";
import { StatusPill } from "@/components/community/StatusPill";
import { ComplaintAdminForm } from "@/components/community/AdminForms";
import { FileGallery } from "@/components/FileGallery";
import { complaintLinks } from "@/lib/complaint-files";
import { APP_NAME } from "@/lib/config";

export const metadata: Metadata = { title: "Requests & complaints" };

type Row = Complaint & {
  households: { id: string; house_name: string; house_number: string | null; family_code: string | null;
    owner: { full_name: string; mobile: string } | null } | null;
};

export default async function Complaints({ searchParams }: PageProps<"/admin/community/complaints">) {
  const { supabase } = await requireAdmin();
  const { show } = await searchParams;
  const filter = (COMPLAINT_STATUSES as readonly string[]).includes(String(show)) ? (show as ComplaintStatus) : show === "all" ? "all" : "active";

  let q = supabase.from("complaints")
    .select("*, households(id, house_name, house_number, family_code, owner:profiles(full_name, mobile))")
    .order("created_at", { ascending: false }).limit(100);
  if (filter === "active") q = q.neq("status", "resolved");
  else if (filter !== "all") q = q.eq("status", filter);
  const { data: rows } = await q.returns<Row[]>();
  const links = await complaintLinks(rows ?? []);

  const tabs = [
    { key: "active", label: "Not solved" },
    ...COMPLAINT_STATUSES.map((s) => ({ key: s, label: STATUS_LABEL[s] })),
    { key: "all", label: "All" },
  ];

  return (
    <>
      <PageHeader title="Requests & complaints" back="/admin/community" subtitle="Families get a notification when you update" />
      <nav className="mb-4 flex gap-2 overflow-x-auto pb-1">
        {tabs.map((t) => (
          <Link prefetch={false} key={t.key} href={`/admin/community/complaints?show=${t.key}`}
            className={`badge whitespace-nowrap px-3 py-1.5 text-sm ${filter === t.key ? "bg-brand-700 text-white" : "bg-slate-100 text-slate-700"}`}>
            {t.label}
          </Link>
        ))}
      </nav>
      {!rows?.length ? <p className="card text-sm text-slate-500">Nothing here. 🎉</p> : (
        <ul className="stagger space-y-3">
          {rows.map((c) => {
            const h = c.households;
            const owner = h?.owner;
            return (
              <li key={c.id} className="card">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{c.category}</p>
                    <p className="font-semibold">{c.title}</p>
                  </div>
                  <StatusPill status={c.status} />
                </div>
                {c.description && <p className="mt-1 whitespace-pre-line text-sm text-slate-700">{c.description}</p>}
                <FileGallery files={c.files} links={links} />
                <p className="mt-2 text-sm text-slate-600">
                  {h ? <Link prefetch={false} href={`/admin/households/${h.id}`} className="font-semibold text-brand-700">{h.house_name} ({h.family_code ?? h.house_number})</Link> : "—"}
                  {owner && <> · {owner.full_name} · {showMobile(owner.mobile)}</>}
                </p>
                <p className="text-xs text-slate-500">Sent {showDateTime(c.created_at)}</p>
                {owner && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    <a href={`tel:+${owner.mobile}`} className="btn-secondary btn-sm"><Phone className="size-4" /> Call</a>
                    <WhatsAppButton mobile={owner.mobile}
                      text={`Hello ${owner.full_name}, this is the ${APP_NAME} committee about your request "${c.title}".`} />
                  </div>
                )}
                <ComplaintAdminForm id={c.id} status={c.status} note={c.admin_note} />
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
