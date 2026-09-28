import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { UUID_RE } from "@/lib/validate";
import { HouseholdForm } from "@/components/HouseholdForm";
import { PageHeader } from "@/components/PageHeader";

export const metadata: Metadata = { title: "Add house" };

export default async function AdminNewHousehold({ searchParams }: PageProps<"/admin/households/new">) {
  const { supabase } = await requireAdmin();
  const owner = String((await searchParams).owner ?? "");
  if (!UUID_RE.test(owner)) notFound();
  const { data: person } = await supabase.from("profiles").select("id, full_name").eq("id", owner).maybeSingle();
  if (!person) notFound();
  const { data: existing } = await supabase.from("households").select("id").eq("owner_id", owner).maybeSingle();
  if (existing) redirect(`/admin/households/${existing.id}`);
  return (
    <>
      <PageHeader title="Add house" subtitle={`For ${person.full_name}`} back={`/admin/residents/${owner}`} />
      <div className="card"><HouseholdForm context="admin" ownerId={owner} /></div>
    </>
  );
}
