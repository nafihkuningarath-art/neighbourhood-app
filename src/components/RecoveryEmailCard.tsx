"use client";

import { useActionState, useState } from "react";
import { Mail, Trash2 } from "lucide-react";
import { confirmVerifyCode, removeRecoveryEmail, sendVerifyCode } from "@/app/actions/recovery";
import type { FormState } from "@/lib/types";
import { ActionButton } from "./ActionButton";
import { FormMessage } from "./FormMessage";
import { useFieldValues } from "./useFieldValues";

/** One form, two steps: "send code" or "confirm code" (decided by the hidden op field) */
async function run(prev: FormState, fd: FormData): Promise<FormState> {
  return fd.get("op") === "confirm" ? confirmVerifyCode(prev, fd) : sendVerifyCode(prev, fd);
}

/**
 * Add / change the recovery email (checked with a 6-digit code).
 * sentTo: a code was already sent to this email when they registered, so start at the code step.
 */
export function RecoveryEmailCard({ current, sentTo, heading = "Recovery email" }: {
  current: string | null; sentTo?: string | null; heading?: string;
}) {
  const [state, action, pending] = useActionState(run, undefined);
  const [stale, setStale] = useState<{ s: FormState } | null>(null); // "send again" pressed on this result
  const { key, v } = useFieldValues(state);
  const changing = stale !== null && stale.s === state;
  const saved = !!state?.ok && state.ok !== "sent";
  const onCodeStep = !changing && (state?.values?.step === "code" || (!!sentTo && !state));
  const codeEmail = v("email") || sentTo || "";

  return (
    <section className="card">
      <h2 className="mb-1 flex items-center gap-2 font-semibold"><Mail className="size-5 text-brand-700" /> {heading}</h2>
      <p className="mb-3 text-sm text-slate-600">
        {current
          ? <>If you forget your password, a code is sent to <b>{current}</b>. Only you can see this.</>
          : "Add your Gmail so you can reset your password yourself if you forget it. Only you can see it."}
      </p>
      {saved ? <FormMessage state={state} /> : onCodeStep ? (
        <form key={key} action={action} className="space-y-3">
          <p className="text-sm text-slate-600">We sent a 6-digit code to <b>{codeEmail}</b>. Check spam too.</p>
          <input type="hidden" name="op" value="confirm" />
          <input type="hidden" name="email" value={codeEmail} />
          <input name="code" required inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="[0-9]{6}"
            className="input text-center font-mono text-2xl tracking-[0.5em]" placeholder="••••••" aria-label="6-digit code" />
          <FormMessage state={state?.error ? { error: state.error } : undefined} />
          <button disabled={pending} className="btn-primary w-full">{pending ? "Checking…" : "Confirm email"}</button>
          <button type="button" onClick={() => setStale({ s: state })} className="w-full text-center text-sm font-semibold text-brand-700">
            Wrong email or no code? Send again
          </button>
        </form>
      ) : (
        <form key={key} action={action} className="space-y-3">
          <input type="hidden" name="op" value="send" />
          <input name="email" type="email" required maxLength={120} autoComplete="email" className="input"
            placeholder="yourname@gmail.com" defaultValue={v("email") || sentTo || ""} aria-label="Email address" />
          <FormMessage state={!changing && state?.error ? { error: state.error } : undefined} />
          <button disabled={pending} className="btn-secondary w-full">
            {pending ? "Sending code…" : current ? "Change email" : sentTo ? "Send code again" : "Add email"}
          </button>
        </form>
      )}
      {current && !onCodeStep && !saved && (
        <div className="mt-3">
          <ActionButton action={removeRecoveryEmail} fields={{}} label="Remove recovery email" icon={<Trash2 className="size-4" />}
            className="btn-secondary btn-sm text-heart-600" />
        </div>
      )}
    </section>
  );
}
