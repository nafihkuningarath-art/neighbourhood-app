import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireFamilyEditor } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { knownCities } from "@/lib/people-files";
import { MemberForm } from "@/components/MemberForm";
import { PageHeader } from "@/components/PageHeader";

export const metadata: Metadata = { title: "Add family member" };

export default async function WaitingNewMember() {
  const { user, waiting } = await requireFamilyEditor();
  if (!waiting) redirect("/home/members/new");
  const { data: house } = await createAdminClient().from("households").select("id").eq("owner_id", user.id).maybeSingle();
  if (!house) redirect("/pending");
  const cities = await knownCities();
  return (
    <main className="page-enter mx-auto max-w-md px-4 py-6">
      <PageHeader title="Add family member" back="/pending/family" />
      <div className="card"><MemberForm context="waiting" cities={cities} /></div>
    </main>
  );
}
