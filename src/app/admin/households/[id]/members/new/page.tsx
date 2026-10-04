import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { UUID_RE } from "@/lib/validate";
import { MemberForm } from "@/components/MemberForm";
import { PageHeader } from "@/components/PageHeader";
import { knownCities } from "@/lib/people-files";

export const metadata: Metadata = { title: "Add member" };

export default async function AdminNewMember({ params }: PageProps<"/admin/households/[id]/members/new">) {
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const { supabase } = await requireAdmin();
  const { data: h } = await supabase.from("households").select("id, house_name").eq("id", id).maybeSingle();
  if (!h) notFound();
  const cities = await knownCities();
  return (
    <>
      <PageHeader title="Add family member" subtitle={h.house_name} back={`/admin/households/${id}`} />
      <div className="card"><MemberForm householdId={id} context="admin" cities={cities} /></div>
    </>
  );
}
