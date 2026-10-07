import { Check, Lock } from "lucide-react";
import { approveUser } from "@/app/actions/admin";
import { ActionButton } from "./ActionButton";
import { FamilyProgress } from "./FamilyProgress";
import { WhatsAppButton } from "./WhatsAppButton";
import { APP_NAME } from "@/lib/config";

/**
 * Approve only when the whole family is added. Shows "x of y added" and a WhatsApp reminder.
 * Only the owner (Dev) can approve an incomplete family (the database enforces this too).
 */
export function ApproveControl({ userId, name, mobile, added, total, hasHouse, isOwner, className = "btn-primary w-full" }: {
  userId: string; name: string; mobile: string; added: number; total: number | null; hasHouse: boolean; isOwner: boolean; className?: string;
}) {
  const complete = hasHouse && !!total && added >= total;
  const reminder = !hasHouse || !total
    ? `Hello ${name}, this is the ${APP_NAME} committee. To approve your registration, please open the app, tell us how many people live in your family and add every family member. Thank you.`
    : `Hello ${name}, this is the ${APP_NAME} committee. You told us ${total} people live in your family, but ${added} ${added === 1 ? "is" : "are"} added so far. Please open the app and add the remaining ${total - added}. We can approve you only after everyone is added. Thank you.`;
  return (
    <div className="space-y-3">
      {total ? <FamilyProgress added={added} total={total} />
        : <p className="rounded-2xl bg-accent-50 p-2.5 text-sm text-accent-700">Family size not given yet.</p>}
      {!complete && <WhatsAppButton mobile={mobile} label="Remind on WhatsApp" text={reminder} />}
      {complete || isOwner ? (
        <ActionButton action={approveUser} fields={{ user_id: userId }}
          label={complete ? "Approve" : "Approve anyway (Dev only)"} icon={<Check className="size-5" />}
          className={complete ? className : "btn-secondary w-full"} pendingLabel="Approving…" />
      ) : (
        <div>
          <button type="button" disabled className="btn-primary w-full cursor-not-allowed opacity-45"><Lock className="size-5" /> Approve</button>
          <p className="mt-1.5 text-center text-xs text-slate-500">You can approve after all family members are added.</p>
        </div>
      )}
    </div>
  );
}
