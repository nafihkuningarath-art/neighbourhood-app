import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { requireFamilyEditor } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { UUID_RE } from "@/lib/validate";
import type { Member } from "@/lib/types";
import { deleteMember } from "@/app/actions/family";
import { ActionButton } from "@/components/ActionButton";
import { MemberForm } from "@/components/MemberForm";
import { PageHeader } from "@/components/PageHeader";
import { knownCities, photoLinks } from "@/lib/people-files";

export const metadata: Metadata = { title: "Edit member" };

export default async function WaitingEditMember({ params }: PageProps<"/pending/family/[id]">) {
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const { user, waiting } = await requireFamilyEditor();
  if (!waiting) redirect(`/home/members/${id}`);
  // Only returns the member if it belongs to MY house
  const { data: member } = await createAdminClient()
    .from("members").select("*, households!inner(owner_id)").eq("id", id).eq("households.owner_id", user.id)
    .maybeSingle<Member>();
  if (!member) notFound();
  const [photos, cities] = await Promise.all([photoLinks([member]), knownCities()]);
  return (
    <main className="page-enter mx-auto max-w-md px-4 py-6">
      <PageHeader title={member.full_name} back="/pending/family" subtitle="Edit details" />
      <div className="card">
        <MemberForm member={member} context="waiting" photoUrl={member.photo_path ? photos[member.photo_path] : null} cities={cities} />
      </div>
      <div className="mt-6">
        <ActionButton action={deleteMember} fields={{ member_id: member.id }} label="Remove this member"
          pendingLabel="Removing…" className="btn w-full text-red-700 hover:bg-red-50" />
      </div>
    </main>
  );
}
