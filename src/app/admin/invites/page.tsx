import type { Metadata } from "next";
import { Users, X } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { siteOrigin } from "@/lib/origin";
import { nowMs, showDateTime, showMobile } from "@/lib/format";
import { revokeInvite } from "@/app/actions/invites";
import { ActionButton } from "@/components/ActionButton";
import { InviteForm, SharedCodeShare } from "@/components/InviteForm";
import { getSharedCode } from "@/lib/shared-code";
import { PageHeader } from "@/components/PageHeader";

export const metadata: Metadata = { title: "Invite a family" };

type Invite = {
  id: string; code_hint: string; label: string; mobile: string; created_at: string;
  expires_at: string; used_at: string | null; revoked_at: string | null;
};

function status(i: Invite, now: number) {
  if (i.used_at) return { text: "Used", cls: "bg-emerald-100 text-emerald-800" };
  if (i.revoked_at) return { text: "Cancelled", cls: "bg-slate-100 text-slate-600" };
  if (new Date(i.expires_at).getTime() < now) return { text: "Expired", cls: "bg-slate-100 text-slate-600" };
  return { text: "Waiting", cls: "bg-accent-100 text-accent-700" };
}

export default async function Invites() {
  const { supabase } = await requireAdmin();
  const [{ data: invites }, site, shared] = await Promise.all([
    supabase.from("invites")
      .select("id, code_hint, label, mobile, created_at, expires_at, used_at, revoked_at")
      .order("created_at", { ascending: false }).limit(60).returns<Invite[]>(),
    siteOrigin(),
    getSharedCode(),
  ]);
  const now = nowMs();

  return (
    <>
      <PageHeader title="Invite a family" back="/admin/requests"
        subtitle="Each family gets its own one-time code. Forwarded codes don't work for anyone else." />
      {shared && (
        <section className="card mb-6 border-accent-200 bg-accent-50">
          <h2 className="mb-1 flex items-center gap-2 font-semibold"><Users className="size-5 text-brand-700" /> Code for everyone</h2>
          <p className="mb-3 text-sm text-slate-600">For the first sign-up: post this in the neighbourhood WhatsApp group. {shared.uses} {shared.uses === 1 ? "family has" : "families have"} registered with it so far.</p>
          <SharedCodeShare code={shared.code} until={shared.until} site={site} />
        </section>
      )}
      {shared && <h2 className="mb-3 font-semibold">Or make a personal code for one family</h2>}
      <section className="card mb-6"><InviteForm site={site} /></section>
      <h2 className="mb-3 font-semibold">Recent codes</h2>
      {!invites?.length ? <p className="card text-sm text-slate-500">No codes made yet.</p> : (
        <ul className="list-card stagger">
          {invites.map((i) => {
            const s = status(i, now);
            return (
              <li key={i.id} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 font-medium"><span className="truncate">{i.label}</span> <span className={`badge shrink-0 ${s.cls}`}>{s.text}</span></p>
                  <p className="truncate text-xs text-slate-500">
                    {showMobile(i.mobile)} · PC-{i.code_hint} · {i.used_at ? `used ${showDateTime(i.used_at)}` : `until ${showDateTime(i.expires_at)}`}
                  </p>
                </div>
                {s.text === "Waiting" && (
                  <ActionButton action={revokeInvite} fields={{ id: i.id }} label="Cancel" pendingLabel="…" icon={<X className="size-4" />} />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
