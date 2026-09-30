import type { Metadata } from "next";
import { Droplet, Phone } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { showDate, showDateTime, showMobile } from "@/lib/format";
import { BLOOD_STATUS_LABEL, type BloodRequest } from "@/lib/types";
import { FormMessage } from "@/components/FormMessage";
import { PageHeader } from "@/components/PageHeader";
import { BloodCloseForm, BloodShareForm } from "@/components/community/AdminForms";

export const metadata: Metadata = { title: "Blood requests" };

type Row = BloodRequest & {
  households: { house_name: string; family_code: string | null } | null;
  requester: { full_name: string } | null;
};

function shareText(b: Row) {
  const title = `${b.blood_group} blood needed — ${b.hospital}`.slice(0, 120);
  const body = [
    `${b.units} ${b.units === 1 ? "unit" : "units"} of ${b.blood_group} blood needed for ${b.patient_name} at ${b.hospital} on ${showDate(b.needed_on)}.`,
    b.note ?? "",
    `If you can donate, please call ${showMobile(b.contact_phone)}.`,
  ].filter(Boolean).join("\n");
  return { title, body };
}

const DONE: Record<string, string> = {
  shared: "Shared with every family. It's now in red at the top of their dashboard.",
  closed: "Closed. It's off the dashboard bar now, and the family was told.",
  declined: "Marked as not shared. The family was told.",
};

export default async function BloodRequests({ searchParams }: PageProps<"/admin/community/blood">) {
  const { supabase } = await requireAdmin();
  const { done } = await searchParams;
  const doneMsg = typeof done === "string" ? DONE[done] : undefined;
  const { data } = await supabase.from("blood_requests")
    .select("*, households(house_name, family_code), requester:profiles(full_name)")
    .order("created_at", { ascending: false }).limit(60).returns<Row[]>();
  const rows = data ?? [];
  const pending = rows.filter((r) => r.status === "pending");
  const shared = rows.filter((r) => r.status === "shared");
  const finished = rows.filter((r) => r.status === "declined" || r.status === "closed");

  return (
    <>
      <PageHeader title="Blood requests" back="/admin/community"
        subtitle="Call the family to check. Then share it — it shows in red on every family's dashboard." />
      {doneMsg && <div className="mb-4"><FormMessage state={{ ok: doneMsg }} /></div>}

      <h2 className="mb-3 flex items-center gap-2 font-semibold"><Droplet className="size-5 text-heart-600" /> To check ({pending.length})</h2>
      {!pending.length ? <p className="card mb-6 text-sm text-slate-500">No new requests.</p> : (
        <ul className="stagger mb-6 space-y-4">
          {pending.map((b) => {
            const t = shareText(b);
            return (
              <li key={b.id} className="card border-heart-100">
                <Details b={b} />
                <a href={`tel:+${b.contact_phone}`} className="btn-primary btn-sm mt-3 w-full">
                  <Phone className="size-4" /> Call {showMobile(b.contact_phone)}
                </a>
                <div className="mt-4 border-t border-slate-100 pt-4"><BloodShareForm id={b.id} title={t.title} body={t.body} /></div>
                <details className="mt-3">
                  <summary className="cursor-pointer text-sm font-semibold text-slate-600">Couldn&apos;t confirm? Don&apos;t share</summary>
                  <div className="mt-2"><BloodCloseForm id={b.id} to="declined" label="Mark as not shared" /></div>
                </details>
              </li>
            );
          })}
        </ul>
      )}

      <h2 className="mb-3 font-semibold">Shared — still looking for donors ({shared.length})</h2>
      {!shared.length ? <p className="card mb-6 text-sm text-slate-500">Nothing shared right now.</p> : (
        <ul className="stagger mb-6 space-y-3">
          {shared.map((b) => (
            <li key={b.id} className="card">
              <Details b={b} />
              <div className="mt-3 border-t border-slate-100 pt-3">
                <BloodCloseForm id={b.id} to="closed" label="Blood arranged — close & take off dashboard" />
              </div>
            </li>
          ))}
        </ul>
      )}

      {finished.length > 0 && (
        <>
          <h2 className="mb-3 font-semibold">Finished</h2>
          <ul className="list-card">
            {finished.map((b) => (
              <li key={b.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <span className="min-w-0 truncate"><b className="text-heart-700">{b.blood_group}</b> · {b.patient_name} · {showDate(b.needed_on)}</span>
                <span className="badge shrink-0 bg-slate-100 text-slate-600">{BLOOD_STATUS_LABEL[b.status]}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

function Details({ b }: { b: Row }) {
  return (
    <div className="flex items-start gap-3">
      <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-heart-600 text-lg font-bold text-white">{b.blood_group}</span>
      <div className="min-w-0 flex-1 text-sm">
        <p className="text-base font-semibold">{b.patient_name}</p>
        <p className="text-slate-700">{b.units} {b.units === 1 ? "unit" : "units"} · {b.hospital} · needed <b>{showDate(b.needed_on)}</b></p>
        <p className="text-slate-500">
          From {b.requester?.full_name ?? "a family"}, {b.households?.house_name ?? "—"}{b.households?.family_code ? ` (${b.households.family_code})` : ""}
          {" · "}{showDateTime(b.created_at)}
        </p>
        {b.note && <p className="mt-1 whitespace-pre-line text-slate-700">{b.note}</p>}
      </div>
    </div>
  );
}
