"use client";

import { useActionState } from "react";
import { Mail, Trash2 } from "lucide-react";
import { confirmVerifyCode, removeRecoveryEmail, sendVerifyCode } from "@/app/actions/recovery";
import { ActionButton } from "./ActionButton";
import { FormMessage } from "./FormMessage";
import { useFieldValues } from "./useFieldValues";

export function RecoveryEmailCard({ current }: { current: string | null }) {
  const [sent, send, sending] = useActionState(sendVerifyCode, undefined);
  const [confirmed, confirm, confirming] = useActionState(confirmVerifyCode, undefined);
  const state = confirmed ?? sent;
  const { key, v } = useFieldValues(state);
  const onCodeStep = state?.values?.step === "code";

  return (
    <section className="card">
      <h2 className="mb-1 flex items-center gap-2 font-semibold"><Mail className="size-5 text-brand-700" /> Recovery email</h2>
      <p className="mb-3 text-sm text-slate-600">
        {current
          ? <>If you forget your password, a code is sent to <b>{current}</b>. Only you can see this.</>
          : "Add your Gmail so you can reset your password yourself if you forget it. Only you can see it."}
      </p>
      {confirmed?.ok ? <FormMessage state={confirmed} /> : onCodeStep ? (
        <form key={key} action={confirm} className="space-y-3">
          <p className="text-sm text-slate-600">We sent a 6-digit code to <b>{v("email")}</b>. Check spam too.</p>
          <input type="hidden" name="email" value={v("email")} />
          <input name="code" required inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="[0-9]{6}"
            className="input text-center font-mono text-2xl tracking-[0.5em]" placeholder="••••••" aria-label="6-digit code" />
          <FormMessage state={confirmed?.error ? { error: confirmed.error } : undefined} />
          <button disabled={confirming} className="btn-primary w-full">{confirming ? "Checking…" : "Confirm email"}</button>
        </form>
      ) : (
        <form key={key} action={send} className="space-y-3">
          <input name="email" type="email" required maxLength={120} autoComplete="email" className="input"
            placeholder="yourname@gmail.com" defaultValue={v("email")} aria-label="Email address" />
          <FormMessage state={state?.error ? { error: state.error } : undefined} />
          <button disabled={sending} className="btn-secondary w-full">{sending ? "Sending code…" : current ? "Change email" : "Add email"}</button>
        </form>
      )}
      {current && !onCodeStep && !confirmed?.ok && (
        <div className="mt-3">
          <ActionButton action={removeRecoveryEmail} fields={{}} label="Remove recovery email" icon={<Trash2 className="size-4" />}
            className="btn-secondary btn-sm text-heart-600" />
        </div>
      )}
    </section>
  );
}
