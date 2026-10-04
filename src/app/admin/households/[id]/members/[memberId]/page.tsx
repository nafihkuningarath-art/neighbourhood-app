import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { UUID_RE } from "@/lib/validate";
import type { Member } from "@/lib/types";
import { deleteMember } from "@/app/actions/family";
import { ActionButton } from "@/components/ActionButton";
import { MemberForm } from "@/components/MemberForm";
import { PageHeader } from "@/components/PageHeader";
import { idLinks, knownCities, photoLinks } from "@/lib/people-files";

export const metadata: Metadata = { title: "Edit member" };

export default async function AdminEditMember({ params }: PageProps<"/admin/households/[id]/members/[memberId]">) {
  const { id, memberId } = await params;
  if (!UUID_RE.test(id) || !UUID_RE.test(memberId)) notFound();
  const { supabase } = await requireAdmin();
  const { data: m } = await supabase.from("members").select("*").eq("id", memberId).eq("household_id", id).maybeSingle<Member>();
  if (!m) notFound();
  const [photos, ids, cities] = await Promise.all([photoLinks([m]), idLinks([m]), knownCities()]);
  return (
    <>
      <PageHeader title={m.full_name} subtitle="Edit details" back={`/admin/households/${id}`} />
      {m.id_path && ids[m.id_path] && (
        <a href={ids[m.id_path]} target="_blank" rel="noopener noreferrer" className="btn-secondary btn-sm mb-4">View ID photo</a>
      )}
      <div className="card"><MemberForm member={m} householdId={id} context="admin" photoUrl={m.photo_path ? photos[m.photo_path] : null} cities={cities} /></div>
      <div className="mt-6">
        <ActionButton action={deleteMember} fields={{ member_id: m.id, context: "admin" }} label="Remove this member"
          pendingLabel="Removing…" className="btn w-full text-red-700 hover:bg-red-50" />
      </div>
    </>
  );
}
