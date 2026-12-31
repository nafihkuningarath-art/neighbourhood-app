"use client";

import { useActionState, useState } from "react";
import { CircleCheck, Clock, Mail } from "lucide-react";
import { fixRecoveryEmail } from "@/app/actions/admin";
import { FormMessage } from "./FormMessage";
import { useFieldValues } from "./useFieldValues";

type Email = { email: string; confirmed: boolean };

/** One saved email: "Yes, this is correct" confirms it, "Change email" corrects it */
function EmailRow({ userId, saved }: { userId: string; saved?: Email }) {
  const [state, action, pending] = useActionState(fixRecoveryEmail, undefined);
  const [changing, setChanging] = useState(!saved);
  const { key, v } = useFieldValues(state);
  const id = `fix_${saved?.email ?? "new"}`;

  return (
    <li className="space-y-3 rounded-2xl border border-slate-200 p-3">
      {saved && (
        <div>
          <p className="font-semibold break-all">{saved.email}</p>
          {saved.confirmed
            ? <span className="badge mt-1 inline-flex items-center gap-1 bg-emerald-50 text-emerald-800"><CircleCheck className="size-3.5" /> Confirmed</span>
            : <span className="badge mt-1 inline-flex items-center gap-1 bg-accent-50 text-accent-700"><Clock className="size-3.5" /> Not confirmed yet</span>}
        </div>
      )}
      <form key={key} action={action} className="space-y-3">
        <input type="hidden" name="user_id" value={userId} />
        {saved && <input type="hidden" name="old" value={saved.email} />}
        {changing ? (
          <>
            <div>
              <label className="label" htmlFor={id}>Correct email</label>
              <input id={id} name="email" type="email" required maxLength={120} autoComplete="off" inputMode="email" className="input"
                placeholder="name@gmail.com" defaultValue={v("email") || saved?.email} />
            </div>
            <button disabled={pending} className="btn-primary w-full">{pending ? "Saving…" : "Save and confirm"}</button>
            {saved && <button type="button" onClick={() => setChanging(false)} className="w-full text-center text-sm font-semibold text-brand-700">Cancel</button>}
          </>
        ) : (
          <div className="flex flex-wrap gap-2">
            {saved && !saved.confirmed && (
              <button name="email" value={saved.email} disabled={pending} className="btn-primary btn-sm">{pending ? "Saving…" : "Yes, this is correct"}</button>
            )}
            <button type="button" onClick={() => setChanging(true)} className="btn-secondary btn-sm">Change email</button>
          </div>
        )}
        <FormMessage state={state?.error ? state : undefined} />
      </form>
    </li>
  );
}

/** Committee admin checks, corrects and confirms a person's recovery email, so "Forgot password" works for them */
export function AdminRecoveryEmail({ userId, firstName, emails }: { userId: string; firstName: string; emails: Email[] }) {
  const ready = emails.some((e) => e.confirmed);
  return (
    <section className="card space-y-3">
      <h2 className="flex items-center gap-2 font-semibold"><Mail className="size-5 text-brand-700" /> Recovery email</h2>
      <p className="text-sm text-slate-600">
        {ready
          ? <>If {firstName} forgets the password, the 6-digit code goes to the confirmed email.</>
          : <><b>Forgot password will not send a code to {firstName} yet.</b> Call {firstName}, check that this email is correct, then confirm it here.</>}
      </p>
      <ul className="space-y-2">
        {emails.length
          ? emails.map((e) => <EmailRow key={`${e.email}${e.confirmed}`} userId={userId} saved={e} />)
          : <EmailRow userId={userId} />}
      </ul>
    </section>
  );
}
