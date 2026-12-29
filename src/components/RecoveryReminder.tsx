import Link from "next/link";
import { ChevronRight, MailPlus } from "lucide-react";
import { emailForAll, recoveryEmails } from "@/lib/email";

/**
 * Shown on the dashboard when the person has no recovery email (older accounts),
 * or, once email codes reach everyone, when their email is not confirmed yet.
 */
export async function RecoveryReminder({ userId }: { userId: string }) {
  const list = await recoveryEmails(userId);
  const confirm = list.length > 0 && emailForAll() && !list.some((r) => r.confirmed);
  if (list.length > 0 && !confirm) return null;
  return (
    <Link prefetch={false} href="/home/account#recovery" className="card flex items-center gap-3 border-accent-200 bg-accent-50 hover:border-accent-500">
      <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-accent-100 text-accent-700">
        <MailPlus className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{confirm ? "Confirm your recovery email" : "Add your recovery email"}</p>
        <p className="text-sm text-slate-600">
          {confirm ? "Type the 6-digit code we email you, so you can reset your password yourself." : "So you can reset your password yourself if you forget it. Takes 1 minute."}
        </p>
      </div>
      <ChevronRight className="size-5 shrink-0 text-slate-400" />
    </Link>
  );
}
