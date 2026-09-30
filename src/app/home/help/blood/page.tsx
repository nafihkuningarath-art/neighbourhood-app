import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { splitMobile } from "@/lib/countries";
import { PageHeader } from "@/components/PageHeader";
import { BloodRequestForm } from "@/components/community/BloodRequestForm";

export const metadata: Metadata = { title: "Need blood" };

export default async function NeedBlood() {
  const { supabase, user, profile } = await requireMember();
  const { data: house } = await supabase.from("households").select("id").eq("owner_id", user.id).maybeSingle();
  if (!house) redirect("/home/household");
  return (
    <>
      <PageHeader title="Need blood" back="/home/help"
        subtitle="A committee admin will call you to check. Then it is shared with all families so donors can help." />
      <div className="card border-heart-100"><BloodRequestForm phone={splitMobile(profile.mobile)} /></div>
    </>
  );
}
