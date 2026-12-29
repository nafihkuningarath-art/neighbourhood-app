import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { UserPlus } from "lucide-react";
import { requireMember } from "@/lib/auth";
import { FamilyProgress } from "@/components/FamilyProgress";
import type { Member } from "@/lib/types";
import { MemberList } from "@/components/MemberList";
import { PageHeader } from "@/components/PageHeader";
import { photoLinks } from "@/lib/people-files";

export const metadata: Metadata = { title: "My family" };

export default async function MyMembers() {
  const { supabase, user } = await requireMember();
  const { data: house } = await supabase.from("households").select("id, family_size, members(*)").eq("owner_id", user.id)
    .order("created_at", { referencedTable: "members" }).maybeSingle<{ id: string; family_size: number | null; members: Member[] }>();
  if (!house) redirect("/home/household");
  const members = house.members;
  const photos = await photoLinks(members); // only my own family's photos (the list above is mine only)
  return (
    <>
      <PageHeader title="My family" back="/home" subtitle={`${members.length} members`}
        action={<Link prefetch={false} href="/home/members/new" className="btn-primary btn-sm"><UserPlus className="size-4" /> Add</Link>} />
      {house.family_size ? (
        <section className="card mb-4">
          <FamilyProgress added={members.length} total={house.family_size} />
          <Link prefetch={false} href="/home/household" className="mt-3 inline-block text-sm font-semibold text-brand-700">Family size is wrong? Change the number</Link>
        </section>
      ) : (
        <Link prefetch={false} href="/home/household" className="card mb-4 block border-accent-200 bg-accent-50 text-sm font-semibold hover:border-accent-500">
          How many people live in your family? Tap here to add the number.
        </Link>
      )}
      <MemberList members={members} hrefBase="/home/members" photos={photos} />
    </>
  );
}
