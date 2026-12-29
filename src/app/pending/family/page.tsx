import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { UserPlus } from "lucide-react";
import { requireFamilyEditor } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { photoLinks } from "@/lib/people-files";
import type { Member } from "@/lib/types";
import { FamilyProgress } from "@/components/FamilyProgress";
import { FamilySizeForm } from "@/components/FamilySizeForm";
import { MemberList } from "@/components/MemberList";
import { PageHeader } from "@/components/PageHeader";

export const metadata: Metadata = { title: "Add your family" };

/** While waiting for approval: add EVERY family member. The committee approves only when everyone is added. */
export default async function WaitingFamily() {
  const { user, waiting } = await requireFamilyEditor();
  if (!waiting) redirect("/home/members");
  const admin = createAdminClient();
  const { data: house } = await admin.from("households").select("id, family_size, members(*)").eq("owner_id", user.id)
    .order("created_at", { referencedTable: "members" }).maybeSingle<{ id: string; family_size: number | null; members: Member[] }>();
  if (!house) redirect("/pending");
  const members = house.members;
  const photos = await photoLinks(members);
  const added = members.length;
  const canAdd = !!house.family_size && added < house.family_size;
  return (
    <main className="page-enter mx-auto max-w-md px-4 py-6">
      <PageHeader title="Add your family" back="/pending"
        subtitle="Add every person who lives in your family. The committee approves you only after everyone is added." />
      <div className="space-y-4">
        <section className="card space-y-4">
          <FamilySizeForm size={house.family_size} />
          <FamilyProgress added={added} total={house.family_size} />
        </section>
        {canAdd ? (
          <Link prefetch={false} href="/pending/family/new" className="btn-primary w-full"><UserPlus className="size-5" /> Add a family member</Link>
        ) : house.family_size ? (
          <p className="rounded-2xl bg-emerald-50 p-3 text-center text-sm font-semibold text-emerald-800">
            ✓ Everyone is added. The committee will check and approve you soon.
          </p>
        ) : null}
        <MemberList members={members} hrefBase="/pending/family" photos={photos} />
      </div>
    </main>
  );
}
