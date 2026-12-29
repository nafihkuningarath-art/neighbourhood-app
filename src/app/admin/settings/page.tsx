import type { Metadata } from "next";
import Link from "next/link";
import { Download, History, KeyRound, UserCog } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { PageHeader } from "@/components/PageHeader";
import { NotificationToggle } from "@/components/NotificationToggle";

export const metadata: Metadata = { title: "Settings" };

export default async function Settings() {
  await requireAdmin();
  return (
    <>
      <PageHeader title="Settings" />
      <div className="space-y-5">
        <NotificationToggle />
        <section className="card">
          <h2 className="mb-1 flex items-center gap-2 font-semibold"><KeyRound className="size-5 text-brand-700" /> Invite codes</h2>
          <p className="mb-4 text-sm text-slate-600">
            Every family gets its own code. It works once, only for their mobile number, and stops working after 1–7 days.
          </p>
          <Link prefetch={false} href="/admin/invites" className="btn-primary w-full sm:w-auto"><KeyRound className="size-5" /> Invite a family</Link>
        </section>
        <section className="card grid gap-3 sm:grid-cols-2">
          <Link prefetch={false} href="/home/account" className="btn-secondary"><UserCog className="size-5" /> My account &amp; password</Link>
          <Link prefetch={false} href="/admin/activity" className="btn-secondary"><History className="size-5" /> Activity log</Link>
          <Link prefetch={false} href="/admin/download" className="btn-secondary"><Download className="size-5" /> Download all data (Excel)</Link>
        </section>
        <section className="card text-sm text-slate-600">
          <h2 className="mb-1 font-semibold text-slate-900">Keeping data safe</h2>
          <ul className="list-disc space-y-1 pl-5">
            <li>Approve only people you know are from the neighbourhood.</li>
            <li>Downloaded Excel files are locked with the export password. Never send the file and the password together.</li>
            <li>Turn off accounts of families who move away.</li>
            <li>Every view, change and download by admins is recorded in the activity log.</li>
          </ul>
        </section>
      </div>
    </>
  );
}
