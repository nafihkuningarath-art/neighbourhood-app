import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { PageHeader } from "@/components/PageHeader";
import { ComplaintForm } from "@/components/community/ComplaintForm";

export const metadata: Metadata = { title: "Report a problem" };

export default async function NewComplaint() {
  const { supabase, user } = await requireMember();
  const { data: house } = await supabase.from("households").select("id").eq("owner_id", user.id).maybeSingle();
  if (!house) redirect("/home/household");
  return (
    <>
      <PageHeader title="Report a problem" back="/home/help" subtitle="Only you and the committee admins can see this." />
      <div className="card"><ComplaintForm /></div>
    </>
  );
}
