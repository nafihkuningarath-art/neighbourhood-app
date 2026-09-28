import type { Metadata } from "next";
import { requireMember } from "@/lib/auth";
import type { Household } from "@/lib/types";
import { HouseholdForm } from "@/components/HouseholdForm";
import { PageHeader } from "@/components/PageHeader";

export const metadata: Metadata = { title: "My house" };

export default async function MyHousehold() {
  const { supabase, user } = await requireMember();
  const { data: house } = await supabase.from("households").select("*").eq("owner_id", user.id).maybeSingle<Household>();
  return (
    <>
      <PageHeader title={house ? "My house" : "Add my house"} back="/home"
        subtitle="Only you and the committee admins can see this." />
      <div className="card"><HouseholdForm household={house} /></div>
    </>
  );
}
