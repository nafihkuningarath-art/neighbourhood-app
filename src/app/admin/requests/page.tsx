import type { Metadata } from "next";
import Link from "next/link";
import { Check, KeyRound, Phone, X } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { showDateTime, showMobile } from "@/lib/format";
import type { Profile } from "@/lib/types";
import { approveUser, rejectUser } from "@/app/actions/admin";
import { ActionButton } from "@/components/ActionButton";
import { PageHeader } from "@/components/PageHeader";
import { WhatsAppButton } from "@/components/WhatsAppButton";

export const metadata: Metadata = { title: "Registration requests" };

export default async function Requests() {
  const { supabase } = await requireAdmin();
  const { data: pending } = await supabase
    .from("profiles").select("*").eq("status", "pending").order("created_at").returns<Profile[]>();

  return (
    <>
      <PageHeader title="Registration requests"
        subtitle="Check each person is really from our neighbourhood before approving. Call them if unsure."
        action={<Link href="/admin/invites" className="btn-primary btn-sm shrink-0"><KeyRound className="size-4" /> Invite</Link>} />
      {!pending?.length ? (
        <p className="card text-sm text-slate-500">No one is waiting for approval. 🎉</p>
      ) : (
        <ul className="stagger space-y-3">
          {pending.map((p) => (
            <li key={p.id} className="card">
              <p className="text-lg font-semibold">{p.full_name}</p>
              <a href={`tel:+${p.mobile}`} className="mt-1 inline-flex items-center gap-1.5 text-brand-700">
                <Phone className="size-4" /> {showMobile(p.mobile)}
              </a>
              <p className="mt-1 text-xs text-slate-500">Registered {showDateTime(p.created_at)}</p>
              <WhatsAppButton mobile={p.mobile} className="mt-2"
                text={`Hello ${p.full_name}, this is the Pazhanjana Care committee. We got your registration and will approve it after a quick check.`} />
              <div className="mt-4 grid grid-cols-2 gap-3">
                <ActionButton action={approveUser} fields={{ user_id: p.id }} label="Approve"
                  icon={<Check className="size-5" />} className="btn-primary w-full" pendingLabel="Approving…" />
                <ActionButton action={rejectUser} fields={{ user_id: p.id }} label="Reject"
                  icon={<X className="size-5" />} className="btn-secondary w-full text-red-700" pendingLabel="Rejecting…" />
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
