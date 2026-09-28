import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Phone, UserPlus } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { showMobile } from "@/lib/format";
import { UUID_RE } from "@/lib/validate";
import type { Household, Member } from "@/lib/types";
import { deleteHousehold } from "@/app/actions/admin";
import { ConfirmDelete } from "@/components/ActionButton";
import { HouseholdForm } from "@/components/HouseholdForm";
import { MemberList } from "@/components/MemberList";
import { PageHeader } from "@/components/PageHeader";
import { WhatsAppButton } from "@/components/WhatsAppButton";

export const metadata: Metadata = { title: "House details" };

type Row = Household & { owner: { id: string; full_name: string; mobile: string } | null; members: Member[] };

export default async function AdminHousehold({ params }: PageProps<"/admin/households/[id]">) {
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const { supabase } = await requireAdmin();
  const { data: h } = await supabase
    .from("households").select("*, owner:profiles(id, full_name, mobile), members(*)")
    .eq("id", id).order("created_at", { referencedTable: "members" }).maybeSingle<Row>();
  if (!h) notFound();
  await supabase.rpc("log_admin_action", { p_action: "view_household", p_record: id });

  return (
    <>
      <PageHeader title={h.house_name} subtitle={`House No. ${h.house_number}${h.family_code ? ` · Family ID ${h.family_code}` : ""}`} back="/admin/households" />
      <div className="space-y-5">
        {h.owner && (
          <section className="card flex items-center justify-between gap-3">
            <div>
              <p className="text-sm text-slate-500">Registered by</p>
              <Link href={`/admin/residents/${h.owner.id}`} className="font-semibold text-brand-700">{h.owner.full_name}</Link>
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <a href={`tel:+${h.owner.mobile}`} className="btn-secondary btn-sm">
                <Phone className="size-4" /> {showMobile(h.owner.mobile)}
              </a>
              <WhatsAppButton mobile={h.owner.mobile} text={`Hello ${h.owner.full_name}, this is the Pazhanjana Care committee.`} />
            </div>
          </section>
        )}
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-semibold">Family members ({h.members.length})</h2>
            <Link href={`/admin/households/${h.id}/members/new`} className="btn-primary btn-sm">
              <UserPlus className="size-4" /> Add
            </Link>
          </div>
          <MemberList members={h.members} hrefBase={`/admin/households/${h.id}/members`} />
        </section>
        <section className="card">
          <h2 className="mb-4 text-lg font-semibold">House details</h2>
          <HouseholdForm household={h} context="admin" />
        </section>
        <details className="card">
          <summary className="cursor-pointer font-semibold text-red-700">Delete this house</summary>
          <div className="mt-4">
            <ConfirmDelete action={deleteHousehold} fields={{ household_id: h.id }} what="this house and all its members" />
          </div>
        </details>
      </div>
    </>
  );
}
