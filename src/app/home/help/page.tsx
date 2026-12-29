import type { Metadata } from "next";
import Link from "next/link";
import { Droplet, Phone, Plus, Siren, Wrench } from "lucide-react";
import { requireMember } from "@/lib/auth";
import { showDate } from "@/lib/format";
import { BLOOD_STATUS_LABEL, type BloodRequest, type Complaint, type EmergencyContact } from "@/lib/types";
import { FormMessage } from "@/components/FormMessage";
import { PageHeader } from "@/components/PageHeader";
import { StatusPill } from "@/components/community/StatusPill";
import { FileGallery } from "@/components/FileGallery";
import { complaintLinks } from "@/lib/complaint-files";

export const metadata: Metadata = { title: "Help" };

export default async function Help({ searchParams }: PageProps<"/home/help">) {
  const { supabase, user } = await requireMember();
  const { sent, blood } = await searchParams;
  const [{ data: contacts }, { data: house }] = await Promise.all([
    supabase.from("emergency_contacts").select("*").order("sort_order").order("name").returns<EmergencyContact[]>(),
    // my own house with its own requests
    supabase.from("households").select("id, complaints(*), blood_requests(*)").eq("owner_id", user.id)
      .order("created_at", { referencedTable: "complaints", ascending: false })
      .order("created_at", { referencedTable: "blood_requests", ascending: false })
      .limit(10, { referencedTable: "blood_requests" })
      .maybeSingle<{ id: string; complaints: Complaint[]; blood_requests: BloodRequest[] }>(),
  ]);
  const mine = house?.complaints ?? [];
  const bloodReqs = house?.blood_requests ?? [];
  const links = await complaintLinks(mine); // only this family's own reports

  return (
    <>
      <PageHeader title="Help" subtitle="Emergency numbers and requests to the committee" />
      {blood && <div className="mb-4"><FormMessage state={{ ok: "Sent! A committee admin will call you soon to check, then share it with all families." }} /></div>}
      {sent && <div className="mb-4"><FormMessage state={{ ok: "Sent! The committee will look into it. You'll get a notification when it's updated." }} /></div>}

      <section className="mb-6">
        <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold"><Siren className="size-5 text-heart-600" /> Emergency contacts</h2>
        {!contacts?.length ? (
          <p className="card text-sm text-slate-500">The committee hasn&apos;t added emergency numbers yet.</p>
        ) : (
          <ul className="list-card stagger">
            {contacts.map((c) => (
              <li key={c.id} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{c.name}</p>
                  <p className="truncate text-xs text-slate-500">{c.category}{c.notes ? ` · ${c.notes}` : ""}</p>
                </div>
                <a href={`tel:${c.phone.replace(/\s/g, "")}`} className="btn-primary btn-sm shrink-0">
                  <Phone className="size-4" /> {c.phone}
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mb-6">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-lg font-semibold"><Droplet className="size-5 text-heart-600" /> Blood</h2>
          {house && <Link prefetch={false} href="/home/help/blood" className="btn btn-sm bg-heart-600 text-white hover:bg-heart-700"><Plus className="size-4" /> Need blood</Link>}
        </div>
        {!bloodReqs?.length ? (
          <p className="card text-sm text-slate-500">Need blood for someone in your family? Tell the committee here and they&apos;ll help find donors.</p>
        ) : (
          <ul className="stagger space-y-3">
            {bloodReqs.map((b) => (
              <li key={b.id} className="card border-heart-100">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-500">Needed {showDate(b.needed_on)} · {b.hospital}</p>
                    <p className="font-semibold"><span className="text-heart-700">{b.blood_group}</span> for {b.patient_name}</p>
                  </div>
                  <span className={`badge shrink-0 ${b.status === "pending" ? "bg-accent-100 text-accent-700" : b.status === "declined" ? "bg-slate-100 text-slate-600" : "bg-emerald-100 text-emerald-800"}`}>
                    {BLOOD_STATUS_LABEL[b.status]}
                  </span>
                </div>
                {b.admin_note && <p className="mt-2 rounded-lg bg-brand-50 p-2.5 text-sm text-brand-900"><b>Committee:</b> {b.admin_note}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-lg font-semibold"><Wrench className="size-5 text-brand-700" /> My requests</h2>
          {house && <Link prefetch={false} href="/home/help/new" className="btn-primary btn-sm"><Plus className="size-4" /> Report a problem</Link>}
        </div>
        {!house ? (
          <p className="card text-sm text-slate-500">Add your house details first to send requests.</p>
        ) : !mine?.length ? (
          <p className="card text-sm text-slate-500">No requests yet. Street light, water, road, waste — tell the committee here.</p>
        ) : (
          <ul className="stagger space-y-3">
            {mine.map((c) => (
              <li key={c.id} className="card">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-500">{c.category} · {showDate(c.created_at)}</p>
                    <p className="font-semibold">{c.title}</p>
                  </div>
                  <StatusPill status={c.status} />
                </div>
                {c.description && <p className="mt-1 whitespace-pre-line text-sm text-slate-600">{c.description}</p>}
                <FileGallery files={c.files} links={links} />
                {c.admin_note && (
                  <p className="mt-2 rounded-lg bg-brand-50 p-2.5 text-sm text-brand-900"><b>Committee:</b> {c.admin_note}</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
