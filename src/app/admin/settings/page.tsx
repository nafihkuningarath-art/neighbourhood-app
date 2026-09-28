import type { Metadata } from "next";
import Link from "next/link";
import { Download, History, KeyRound } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { InviteCodeForm } from "@/components/AccountForms";
import { PageHeader } from "@/components/PageHeader";
import { NotificationToggle } from "@/components/NotificationToggle";

export const metadata: Metadata = { title: "Settings" };

export default async function Settings() {
  const { supabase } = await requireAdmin();
  const { data } = await supabase.from("app_settings").select("invite_code").eq("id", 1).maybeSingle();
  return (
    <>
      <PageHeader title="Settings" />
      <div className="space-y-5">
        <NotificationToggle />
        <section className="card">
          <h2 className="mb-1 flex items-center gap-2 font-semibold"><KeyRound className="size-5 text-brand-700" /> Neighbourhood code</h2>
          <p className="mb-4 text-sm text-slate-600">
            People need this code to register. Share it only in the neighbourhood WhatsApp group.
            Change it if it gets shared outside.
          </p>
          <InviteCodeForm current={data?.invite_code ?? ""} />
        </section>
        <section className="card grid gap-3 sm:grid-cols-2">
          <Link href="/admin/activity" className="btn-secondary"><History className="size-5" /> Activity log</Link>
          <a href="/admin/export" className="btn-secondary"><Download className="size-5" /> Download all data (Excel)</a>
        </section>
        <section className="card text-sm text-slate-600">
          <h2 className="mb-1 font-semibold text-slate-900">Keeping data safe</h2>
          <ul className="list-disc space-y-1 pl-5">
            <li>Approve only people you know are from the neighbourhood.</li>
            <li>Downloaded Excel files contain everyone&apos;s details. Don&apos;t forward them on WhatsApp.</li>
            <li>Turn off accounts of families who move away.</li>
            <li>Every view, change and download by admins is recorded in the activity log.</li>
          </ul>
        </section>
      </div>
    </>
  );
}
