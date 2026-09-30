import Link from "next/link";
import { ChevronRight, MailPlus } from "lucide-react";
import { emailForAll } from "@/lib/email";
import { createAdminClient } from "@/lib/supabase/admin";

/** Existing members without a recovery email see this until they add one (only once emails reach everyone) */
export async function RecoveryReminder({ userId }: { userId: string }) {
  if (!emailForAll()) return null;
  const { data: email } = await createAdminClient().rpc("sys_recovery_email_get", { p_user: userId });
  if (typeof email === "string" && email) return null;
  return (
    <Link href="/home/account#recovery" className="card flex items-center gap-3 border-accent-200 bg-accent-50 hover:border-accent-500">
      <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-accent-100 text-accent-700">
        <MailPlus className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">Add your recovery email</p>
        <p className="text-sm text-slate-600">So you can reset your password yourself if you forget it. Takes 1 minute.</p>
      </div>
      <ChevronRight className="size-5 shrink-0 text-slate-400" />
    </Link>
  );
}
