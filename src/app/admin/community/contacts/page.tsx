import type { Metadata } from "next";
import { Phone, Trash2 } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { deleteContact } from "@/app/actions/community";
import type { EmergencyContact } from "@/lib/types";
import { ActionButton } from "@/components/ActionButton";
import { PageHeader } from "@/components/PageHeader";
import { ContactForm } from "@/components/community/AdminForms";

export const metadata: Metadata = { title: "Emergency contacts" };

export default async function Contacts() {
  const { supabase } = await requireAdmin();
  const { data: contacts } = await supabase.from("emergency_contacts").select("*")
    .order("sort_order").order("name").returns<EmergencyContact[]>();

  return (
    <>
      <PageHeader title="Emergency contacts" back="/admin/community" subtitle="Shown to every family on the Help tab" />
      <section className="card mb-6">
        <h2 className="mb-3 font-semibold">Add a number</h2>
        <ContactForm />
      </section>
      <h2 className="mb-3 font-semibold">Numbers ({contacts?.length ?? 0})</h2>
      {!contacts?.length ? <p className="card text-sm text-slate-500">No numbers yet. Start with Ambulance 108, Police 112, Fire 101.</p> : (
        <ul className="list-card stagger">
          {contacts.map((c) => (
            <li key={c.id} className="flex items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{c.name}</p>
                <p className="truncate text-xs text-slate-500">{c.category} · {c.phone}{c.notes ? ` · ${c.notes}` : ""}</p>
              </div>
              <a href={`tel:${c.phone.replace(/\s/g, "")}`} className="btn-secondary btn-sm" aria-label={`Call ${c.name}`}><Phone className="size-4" /></a>
              <ActionButton action={deleteContact} fields={{ id: c.id }} label="Delete" pendingLabel="…" icon={<Trash2 className="size-4" />} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
