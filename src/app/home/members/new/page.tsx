import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { MemberForm } from "@/components/MemberForm";
import { PageHeader } from "@/components/PageHeader";
import { knownCities } from "@/lib/people-files";

export const metadata: Metadata = { title: "Add member" };

export default async function NewMember() {
  const { supabase, user } = await requireMember();
  const { data: house } = await supabase.from("households").select("id").eq("owner_id", user.id).maybeSingle();
  if (!house) redirect("/home/household");
  const cities = await knownCities();
  return (
    <>
      <PageHeader title="Add family member" back="/home/members" />
      <div className="card"><MemberForm cities={cities} /></div>
    </>
  );
}
