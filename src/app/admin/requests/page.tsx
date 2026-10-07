import type { Metadata } from "next";
import Link from "next/link";
import { House, KeyRound, Phone, X } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { showDateTime, showMobile } from "@/lib/format";
import { photoLinks } from "@/lib/people-files";
import type { Household, Member, Profile } from "@/lib/types";
import { rejectUser } from "@/app/actions/admin";
import { ActionButton } from "@/components/ActionButton";
import { FaceTwinsNotice, SizeChangedNote } from "@/components/AdminFlags";
import { faceTwinsFor } from "@/lib/face-prints";
import { ApproveControl } from "@/components/ApproveControl";
import { isOwner } from "@/lib/owner";
import { PageHeader } from "@/components/PageHeader";
import { PersonCard } from "@/components/PersonCard";
import { WhatsAppButton } from "@/components/WhatsAppButton";
import { APP_NAME } from "@/lib/config";

export const metadata: Metadata = { title: "Registration requests" };

type House = Household & { members: Member[] };

export default async function Requests() {
  const { supabase, user } = await requireAdmin();
  const viewerIsOwner = await isOwner(user.id);
  const { data: pending } = await supabase
    .from("profiles").select("*").eq("status", "pending").order("created_at").returns<Profile[]>();
  const ids = (pending ?? []).map((p) => p.id);
  const { data: houses } = ids.length
    ? await supabase.from("households").select("*, members(*)").in("owner_id", ids).returns<House[]>()
    : { data: [] as House[] };
  const houseOf = new Map((houses ?? []).map((h) => [h.owner_id, h]));
  const people = (houses ?? []).flatMap((h) => h.members);
  const photos = await photoLinks(people);
  const twinsOf = new Map(await Promise.all((houses ?? []).map(async (h) => [h.id, await faceTwinsFor(h.id)] as const)));

  return (
    <>
      <PageHeader title="Registration requests"
        subtitle="Approve only after the whole family is added. Check the photo and house. Call them if unsure."
        action={<Link href="/admin/invites" className="btn-primary btn-sm shrink-0"><KeyRound className="size-4" /> Invite</Link>} />
      {!pending?.length ? (
        <p className="card text-sm text-slate-500">No one is waiting for approval. 🎉</p>
      ) : (
        <ul className="stagger space-y-4">
          {pending.map((p) => {
            const h = houseOf.get(p.id);
            const self = h?.members.find((m) => m.mobile === p.mobile) ?? h?.members[0];
            return (
              <li key={p.id} className="card">
                {self ? (
                  <PersonCard m={self} photoUrl={self.photo_path ? photos[self.photo_path] : undefined} />
                ) : (
                  <>
                    <p className="text-lg font-semibold">{p.full_name}</p>
                    <p className="badge mt-1 bg-accent-50 text-accent-700">Details not filled in yet</p>
                  </>
                )}
                <div className="mt-3 rounded-2xl bg-slate-50 p-3 text-sm">
                  {h ? (
                    <p className="flex items-start gap-2">
                      <House className="mt-0.5 size-4 shrink-0 text-brand-700" />
                      <span><b>{h.house_name}</b>{h.house_number ? ` · No. ${h.house_number}` : ""} · {h.local_area ?? "—"}
                        {h.address ? <span className="block text-slate-500">{h.address}</span> : null}</span>
                    </p>
                  ) : <p className="text-slate-500">No house details yet. They&apos;ll see a form to finish when they log in.</p>}
                </div>
                <a href={`tel:+${p.mobile}`} className="mt-3 inline-flex items-center gap-1.5 text-brand-700">
                  <Phone className="size-4" /> {showMobile(p.mobile)}
                </a>
                <p className="mt-1 text-xs text-slate-500">Registered {showDateTime(p.created_at)}</p>
                <WhatsAppButton mobile={p.mobile} className="mt-2"
                  text={`Hello ${p.full_name}, this is the ${APP_NAME} committee. We got your registration and will approve it after a quick check.`} />
                {h && (
                  <div className="mt-3 space-y-3">
                    <SizeChangedNote first={h.family_size_first} now={h.family_size} />
                    <FaceTwinsNotice twins={twinsOf.get(h.id) ?? []} />
                  </div>
                )}
                <div className="mt-4">
                  <ApproveControl userId={p.id} name={p.full_name} mobile={p.mobile} added={h?.members.length ?? 0}
                    total={h?.family_size ?? null} hasHouse={!!h} isOwner={viewerIsOwner} />
                  <div className="mt-3">
                    <ActionButton action={rejectUser} fields={{ user_id: p.id }} label="Reject"
                      icon={<X className="size-5" />} className="btn-secondary w-full text-red-700" pendingLabel="Rejecting…" />
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
