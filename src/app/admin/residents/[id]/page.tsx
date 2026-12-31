import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Building2, KeyRound, Phone } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { showDateTime, showMobile } from "@/lib/format";
import { UUID_RE } from "@/lib/validate";
import type { Profile } from "@/lib/types";
import { deleteAccount, rejectUser, resetPassword, setActive } from "@/app/actions/admin";
import { ActionButton, ConfirmDelete } from "@/components/ActionButton";
import { ApproveControl } from "@/components/ApproveControl";
import { AdminRecoveryEmail } from "@/components/AdminRecoveryEmail";
import { recoveryEmails } from "@/lib/email";
import { isOwner } from "@/lib/owner";
import { PageHeader, StatusBadge } from "@/components/PageHeader";
import { FaceTwinsCheck, SizeChangedNote } from "@/components/AdminFlags";
import { WhatsAppButton } from "@/components/WhatsAppButton";
import { APP_NAME } from "@/lib/config";

export const metadata: Metadata = { title: "Person" };

export default async function Resident({ params }: PageProps<"/admin/residents/[id]">) {
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const { supabase, user } = await requireAdmin();
  const [{ data: p }, { data: house }, viewerIsOwner, emails] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", id).maybeSingle<Profile>(),
    supabase.from("households").select("id, house_name, house_number, family_size, family_size_first, members(count)").eq("owner_id", id).maybeSingle(),
    isOwner(user.id),
    recoveryEmails(id),
  ]);
  if (!p) notFound();
  const addedCount = house?.members[0]?.count ?? 0;
  const self = p.id === user.id;
  const f = { user_id: p.id };

  return (
    <>
      <PageHeader title={p.full_name} back="/admin/residents" />
      <div className="space-y-5">
        <section className="card space-y-2 text-sm">
          <div className="flex items-center justify-between">
            <StatusBadge status={p.status} active={p.is_active} />
            <span className="badge bg-slate-100 capitalize text-slate-700">{p.role}</span>
          </div>
          <a href={`tel:+${p.mobile}`} className="flex items-center gap-1.5 font-medium text-brand-700">
            <Phone className="size-4" /> {showMobile(p.mobile)}
          </a>
          <WhatsAppButton mobile={p.mobile} text={`Hello ${p.full_name}, this is the ${APP_NAME} committee.`} />
          <p className="text-slate-500">Registered: {showDateTime(p.created_at)}</p>
          {p.approved_at && <p className="text-slate-500">Approved: {showDateTime(p.approved_at)}</p>}
          <p className="text-slate-500">Consent given: {p.consent_given ? "Yes" : "No"}</p>
        </section>

        <section className="card">
          <h2 className="mb-2 flex items-center gap-2 font-semibold"><Building2 className="size-5 text-brand-700" /> House</h2>
          {house ? (
            <Link href={`/admin/households/${house.id}`} prefetch={false} className="font-medium text-brand-700">
              {house.house_name}{house.house_number ? ` (No. ${house.house_number})` : ""} →
            </Link>
          ) : (
            <div className="flex items-center justify-between gap-3 text-sm text-slate-500">
              No house added yet.
              <Link prefetch={false} href={`/admin/households/new?owner=${p.id}`} className="btn-secondary btn-sm">Add house</Link>
            </div>
          )}
        </section>

        <SizeChangedNote first={house?.family_size_first} now={house?.family_size} />
        {house && <FaceTwinsCheck householdId={house.id} />}

        {self ? (
          <p className="card text-sm text-slate-500">This is your own account. Use &quot;My family → Account&quot; to change your name or password.</p>
        ) : p.role === "admin" ? (
          <p className="card text-sm text-slate-500">This is a committee admin account. It can&apos;t be changed from here.</p>
        ) : (
          <>
            <section className="card space-y-3">
              <h2 className="font-semibold">Account actions</h2>
              <div className="flex flex-wrap gap-3">
                {p.status !== "approved" && (
                  <div className="w-full">
                    <ApproveControl userId={p.id} name={p.full_name} mobile={p.mobile} added={addedCount ?? 0}
                      total={house?.family_size ?? null} hasHouse={!!house} isOwner={viewerIsOwner} />
                  </div>
                )}
                {p.status === "pending" && <ActionButton action={rejectUser} fields={f} label="Reject" />}
                {p.status === "approved" && (p.is_active
                  ? <ActionButton action={setActive} fields={{ ...f, active: "false" }} label="Turn account off" />
                  : <ActionButton action={setActive} fields={{ ...f, active: "true" }} label="Turn account on" />)}
              </div>
            </section>

            <AdminRecoveryEmail userId={p.id} firstName={p.full_name.split(" ")[0]} emails={emails} />

            <section className="card space-y-3">
              <h2 className="flex items-center gap-2 font-semibold"><KeyRound className="size-5 text-brand-700" /> Forgot password?</h2>
              <p className="text-sm text-slate-600">
                This makes a new temporary password. Tell it to {p.full_name.split(" ")[0]} by phone, and ask them to change it after logging in.
              </p>
              <ActionButton action={resetPassword} fields={f} label="Reset password" pendingLabel="Resetting…" />
            </section>

            <details className="card">
              <summary className="cursor-pointer font-semibold text-red-700">Delete account and all data</summary>
              <div className="mt-4">
                <ConfirmDelete action={deleteAccount} fields={f} what="this account, house and family members" />
              </div>
            </details>
          </>
        )}
      </div>
    </>
  );
}
