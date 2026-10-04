import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { UserPlus } from "lucide-react";
import { requireMember } from "@/lib/auth";
import type { Member } from "@/lib/types";
import { MemberList } from "@/components/MemberList";
import { PageHeader } from "@/components/PageHeader";
import { photoLinks } from "@/lib/people-files";

export const metadata: Metadata = { title: "My family" };

export default async function MyMembers() {
  const { supabase, user } = await requireMember();
  const { data: house } = await supabase.from("households").select("id").eq("owner_id", user.id).maybeSingle();
  if (!house) redirect("/home/household");
  const { data: members } = await supabase
    .from("members").select("*").eq("household_id", house.id).order("created_at").returns<Member[]>();
  const photos = await photoLinks(members ?? []); // only my own family's photos (the list above is mine only)
  return (
    <>
      <PageHeader title="My family" back="/home" subtitle={`${members?.length ?? 0} members`}
        action={<Link href="/home/members/new" className="btn-primary btn-sm"><UserPlus className="size-4" /> Add</Link>} />
      <MemberList members={members ?? []} hrefBase="/home/members" photos={photos} />
    </>
  );
}
