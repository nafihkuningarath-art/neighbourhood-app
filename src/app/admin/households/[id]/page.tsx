import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Phone, UserPlus } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { showMobile } from "@/lib/format";
import { UUID_RE } from "@/lib/validate";
import type { Household, Member } from "@/lib/types";
import { deleteHousehold, removeMemberPhoto } from "@/app/actions/admin";
import { RemovePhotoButton } from "@/components/RemovePhotoButton";
import { ConfirmDelete } from "@/components/ActionButton";
import { HouseholdForm } from "@/components/HouseholdForm";
import { PersonCard } from "@/components/PersonCard";
import { photoLinks } from "@/lib/people-files";
import { PageHeader } from "@/components/PageHeader";
import { WhatsAppButton } from "@/components/WhatsAppButton";
import { FaceTwinsNotice, SizeChangedNote } from "@/components/AdminFlags";
import { faceTwinsFor } from "@/lib/face-prints";
import { FamilyProgress } from "@/components/FamilyProgress";
import { APP_NAME } from "@/lib/config";

export const metadata: Metadata = { title: "House details" };

type Row = Household & { owner: { id: string; full_name: string; mobile: string } | null; members: Member[] };

export default async function AdminHousehold({ params }: PageProps<"/admin/households/[id]">) {
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const { supabase } = await requireAdmin();
  const { data: h } = await supabase
    .from("households").select("*, owner:profiles(id, full_name, mobile), members(*)")
    .eq("id", id).order("created_at", { referencedTable: "members" }).maybeSingle<Row>();
  if (!h) notFound();
  await supabase.rpc("log_admin_action", { p_action: "view_household", p_record: id });
  const photos = await photoLinks(h.members);
  const twins = await faceTwinsFor(h.id);

  return (
    <>
      <PageHeader title={h.house_name} subtitle={[h.house_number && `House No. ${h.house_number}`, h.local_area, h.family_code && `Family ID ${h.family_code}`].filter(Boolean).join(" · ")} back="/admin/households" />
      <div className="space-y-5">
        {h.owner && (
          <section className="card flex items-center justify-between gap-3">
            <div>
              <p className="text-sm text-slate-500">Registered by</p>
              <Link href={`/admin/residents/${h.owner.id}`} className="font-semibold text-brand-700">{h.owner.full_name}</Link>
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <a href={`tel:+${h.owner.mobile}`} className="btn-secondary btn-sm">
                <Phone className="size-4" /> {showMobile(h.owner.mobile)}
              </a>
              <WhatsAppButton mobile={h.owner.mobile} text={`Hello ${h.owner.full_name}, this is the ${APP_NAME} committee.`} />
            </div>
          </section>
        )}
        <SizeChangedNote first={h.family_size_first} now={h.family_size} />
        <FaceTwinsNotice twins={twins} />
        <section>
          {h.family_size ? (
            <div className="card mb-3">
              <FamilyProgress added={h.members.length} total={h.family_size} />
              {h.owner && h.members.length < h.family_size && (
                <WhatsAppButton mobile={h.owner.mobile} label="Remind on WhatsApp" className="mt-3"
                  text={`Hello ${h.owner.full_name}, this is the ${APP_NAME} committee. You told us ${h.family_size} people live in your family, but ${h.members.length} ${h.members.length === 1 ? "is" : "are"} added so far. Please open the app, go to My family and add the rest. Thank you.`} />
              )}
            </div>
          ) : <p className="card mb-3 text-sm text-slate-500">Family size not given yet.</p>}
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-semibold">Family members ({h.members.length})</h2>
            <Link href={`/admin/households/${h.id}/members/new`} className="btn-primary btn-sm">
              <UserPlus className="size-4" /> Add
            </Link>
          </div>
          {!h.members.length ? <p className="card text-sm text-slate-500">No family members added yet.</p> : (
            <ul className="stagger space-y-3">
              {h.members.map((m) => (
                <li key={m.id} className="card">
                  <PersonCard m={m} photoUrl={m.photo_path ? photos[m.photo_path] : undefined}>
                    <Link href={`/admin/households/${h.id}/members/${m.id}`} className="mt-2 inline-block font-semibold text-brand-700">Edit →</Link>
                    {m.photo_path && !(m.mobile && m.mobile === h.owner?.mobile) && (
                      <RemovePhotoButton action={removeMemberPhoto} memberId={m.id} />
                    )}
                  </PersonCard>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="card">
          <h2 className="mb-4 text-lg font-semibold">House details</h2>
          <HouseholdForm household={h} context="admin" />
        </section>
        <details className="card">
          <summary className="cursor-pointer font-semibold text-red-700">Delete this house</summary>
          <div className="mt-4">
            <ConfirmDelete action={deleteHousehold} fields={{ household_id: h.id }} what="this house and all its members" />
          </div>
        </details>
      </div>
    </>
  );
}
