import type { Metadata } from "next";
import Link from "next/link";
import { Phone, Plus, Siren, Wrench } from "lucide-react";
import { requireMember } from "@/lib/auth";
import { showDate } from "@/lib/format";
import type { Complaint, EmergencyContact } from "@/lib/types";
import { FormMessage } from "@/components/FormMessage";
import { PageHeader } from "@/components/PageHeader";
import { StatusPill } from "@/components/community/StatusPill";

export const metadata: Metadata = { title: "Help" };

export default async function Help({ searchParams }: PageProps<"/home/help">) {
  const { supabase, user } = await requireMember();
  const { sent } = await searchParams;
  const { data: house } = await supabase.from("households").select("id").eq("owner_id", user.id).maybeSingle();
  const [{ data: contacts }, { data: mine }] = await Promise.all([
    supabase.from("emergency_contacts").select("*").order("sort_order").order("name").returns<EmergencyContact[]>(),
    house
      ? supabase.from("complaints").select("*").eq("household_id", house.id).order("created_at", { ascending: false }).returns<Complaint[]>()
      : Promise.resolve({ data: [] as Complaint[] }),
  ]);

  return (
    <>
      <PageHeader title="Help" subtitle="Emergency numbers and requests to the committee" />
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

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-lg font-semibold"><Wrench className="size-5 text-brand-700" /> My requests</h2>
          {house && <Link href="/home/help/new" className="btn-primary btn-sm"><Plus className="size-4" /> Report a problem</Link>}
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
