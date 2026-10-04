import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { UUID_RE } from "@/lib/validate";
import type { Member } from "@/lib/types";
import { deleteMember } from "@/app/actions/family";
import { ActionButton } from "@/components/ActionButton";
import { MemberForm } from "@/components/MemberForm";
import { PageHeader } from "@/components/PageHeader";
import { knownCities, photoLinks } from "@/lib/people-files";

export const metadata: Metadata = { title: "Edit member" };

export default async function EditMember({ params }: PageProps<"/home/members/[id]">) {
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const { supabase, user } = await requireMember();
  // Only returns the member if it belongs to MY house
  const { data: member } = await supabase
    .from("members").select("*, households!inner(owner_id)").eq("id", id).eq("households.owner_id", user.id)
    .maybeSingle<Member>();
  if (!member) notFound();
  const [photos, cities] = await Promise.all([photoLinks([member]), knownCities()]);
  return (
    <>
      <PageHeader title={member.full_name} back="/home/members" subtitle="Edit details" />
      <div className="card"><MemberForm member={member} photoUrl={member.photo_path ? photos[member.photo_path] : null} cities={cities} /></div>
      <div className="mt-6">
        <ActionButton action={deleteMember} fields={{ member_id: member.id }} label="Remove this member"
          pendingLabel="Removing…" className="btn w-full text-red-700 hover:bg-red-50" />
      </div>
    </>
  );
}
