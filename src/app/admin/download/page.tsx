import type { Metadata } from "next";
import { Download, Lock } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { FormMessage } from "@/components/FormMessage";
import { PageHeader } from "@/components/PageHeader";
import { PasswordInput } from "@/components/PasswordInput";

export const metadata: Metadata = { title: "Download data" };

const ERRORS: Record<string, string> = {
  wrong: "Wrong export password. Nothing was downloaded.",
  locked: "Too many wrong tries. Downloads are locked for a few minutes. Please wait and try again.",
  locked_owner: "Too many wrong tries. Downloads are locked until the owner unlocks them.",
  not_set: "Downloads are turned off right now.",
  error: "Could not make the file. Please try again.",
};

export default async function ExportPage({ searchParams }: PageProps<"/admin/download">) {
  await requireAdmin();
  const { data: plainRaw } = await createAdminClient().rpc("sys_export_is_plain");
  const plain = plainRaw === true;
  const e = String((await searchParams).e ?? "");
  return (
    <>
      <PageHeader title="Download data" back="/admin/households" subtitle="Excel file with every house and family member" />
      <section className="card space-y-4">
        <p className="flex items-start gap-3 rounded-2xl bg-brand-50 p-3.5 text-sm text-brand-900">
          <Lock className="mt-0.5 size-5 shrink-0" />
          {plain
            ? "No password is asked right now. The file opens in Google Sheets and Excel. Keep it safe, never forward it, and delete it when you are done."
            : "Type the export password to download. The downloaded file opens freely in Google Sheets and Excel, so keep it safe, never forward it, and delete it when you are done."}
        </p>
        {ERRORS[e] && <FormMessage state={{ error: ERRORS[e] }} />}
        <form method="post" action="/admin/export/file" className="space-y-4">
          {!plain && (
            <div>
              <label className="label" htmlFor="password">Export password</label>
              <PasswordInput id="password" name="password" autoComplete="off" required />
            </div>
          )}
          <button className="btn-primary w-full"><Download className="size-5" /> {plain ? "Download Excel file" : "Download Excel file"}</button>
        </form>
        <p className="text-xs text-slate-500">Every download is recorded with your name and time, and the name is printed inside the file.</p>
      </section>
    </>
  );
}
