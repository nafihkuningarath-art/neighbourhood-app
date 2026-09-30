import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, IdCard, LogOut, ShieldCheck } from "lucide-react";
import { requireMember } from "@/lib/auth";
import { logout } from "@/app/actions/auth";
import { showDate, showMobile } from "@/lib/format";
import { ChangePasswordForm, NameForm } from "@/components/AccountForms";
import { PageHeader } from "@/components/PageHeader";
import { NotificationToggle } from "@/components/NotificationToggle";
import { isOwner } from "@/lib/owner";
import { emailEnabled, maskEmail } from "@/lib/email";
import { createAdminClient } from "@/lib/supabase/admin";
import { RecoveryEmailCard } from "@/components/RecoveryEmailCard";

export const metadata: Metadata = { title: "My account" };

export default async function Account() {
  const { profile, user } = await requireMember();
  const owner = await isOwner(user.id);
  const withEmail = emailEnabled();
  const recovery = withEmail
    ? ((await createAdminClient().rpc("sys_recovery_email_get", { p_user: user.id })).data as string | null)
    : null;
  return (
    <>
      <PageHeader title="My account" back="/home" />
      <div className="space-y-5">
        <section className="card space-y-1 text-sm">
          <p><span className="text-slate-500">Mobile (login):</span> <b>{showMobile(profile.mobile)}</b></p>
          <p><span className="text-slate-500">Role:</span> <b className="capitalize">{profile.role}</b></p>
          <p><span className="text-slate-500">Member since:</span> {showDate(profile.approved_at ?? profile.created_at)}</p>
          <p className="pt-2 text-xs text-slate-500">To change your mobile number, please contact the committee.</p>
        </section>
        <NotificationToggle />
        <Link href="/home/id" className="card flex items-center gap-3 hover:border-brand-600">
          <IdCard className="size-6 text-brand-700" />
          <span className="flex-1 font-semibold">My family ID card</span>
          <ChevronRight className="size-5 text-slate-400" />
        </Link>
        <section className="card"><NameForm name={profile.full_name} /></section>
        {withEmail && <div id="recovery" className="scroll-mt-24"><RecoveryEmailCard current={recovery ? maskEmail(recovery) : null} /></div>}
        <section className="card">
          <h2 className="mb-3 font-semibold">Change password</h2>
          <ChangePasswordForm />
        </section>
        <section className="card text-sm text-slate-600">
          <h2 className="mb-1 font-semibold text-slate-900">Your privacy</h2>
          Your family&apos;s details are visible only to you, approved committee admins, and the app&apos;s technical
          administrator (for security checks). Every change and every admin view is recorded. To have all your data
          deleted, contact the committee.
        </section>
        {owner && (
          <Link href="/owner" className="card flex items-center gap-3 border-slate-300 hover:border-brand-600">
            <ShieldCheck className="size-6 text-brand-700" />
            <span className="flex-1 font-semibold">Owner console</span>
            <ChevronRight className="size-5 text-slate-400" />
          </Link>
        )}
        <form action={logout}>
          <button className="btn-secondary w-full"><LogOut className="size-5" /> Log out</button>
        </form>
      </div>
    </>
  );
}
