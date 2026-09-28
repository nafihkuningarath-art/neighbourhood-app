import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, IdCard, LogOut } from "lucide-react";
import { requireMember } from "@/lib/auth";
import { logout } from "@/app/actions/auth";
import { showDate, showMobile } from "@/lib/format";
import { ChangePasswordForm, NameForm } from "@/components/AccountForms";
import { PageHeader } from "@/components/PageHeader";
import { NotificationToggle } from "@/components/NotificationToggle";

export const metadata: Metadata = { title: "My account" };

export default async function Account() {
  const { profile } = await requireMember();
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
        <section className="card">
          <h2 className="mb-3 font-semibold">Change password</h2>
          <ChangePasswordForm />
        </section>
        <section className="card text-sm text-slate-600">
          <h2 className="mb-1 font-semibold text-slate-900">Your privacy</h2>
          Your family&apos;s details are visible only to you and approved committee admins. Every change and every
          admin view is recorded. To have all your data deleted, contact the committee.
        </section>
        <form action={logout}>
          <button className="btn-secondary w-full"><LogOut className="size-5" /> Log out</button>
        </form>
      </div>
    </>
  );
}
