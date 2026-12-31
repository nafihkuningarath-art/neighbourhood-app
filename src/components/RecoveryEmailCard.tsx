"use client";

import { useActionState, useState } from "react";
import { CircleCheck, Clock, Mail, MailPlus, Trash2 } from "lucide-react";
import { confirmVerifyCode, removeRecoveryEmail, sendVerifyCode } from "@/app/actions/recovery";
import type { FormState } from "@/lib/types";
import { ActionButton } from "./ActionButton";
import { FormMessage } from "./FormMessage";
import { useFieldValues } from "./useFieldValues";

/** One form, two steps: "send code / save" or "confirm code" (decided by the hidden op field) */
async function run(prev: FormState, fd: FormData): Promise<FormState> {
  return fd.get("op") === "confirm" ? confirmVerifyCode(prev, fd) : sendVerifyCode(prev, fd);
}

export type ShownEmail = { email: string; masked: string; confirmed: boolean };

/**
 * The person's recovery emails (the first one is given at registration), with
 * "Add another recovery email" (max 2) and, once email codes reach everyone, "Confirm" with a 6-digit code.
 * sentTo: a code was already sent to this email (at registration), so start at the code step.
 */
export function RecoveryEmailCard({ emails, codesOn, max = 2, sentTo, heading = "Recovery email" }: {
  emails: ShownEmail[]; codesOn: boolean; max?: number; sentTo?: string | null; heading?: string;
}) {
  const [state, action, pending] = useActionState(run, undefined);
  const [stale, setStale] = useState<{ s: FormState } | null>(null); // "send again" pressed on this result
  const [adding, setAdding] = useState(false);
  const { key, v } = useFieldValues(state);
  const changing = stale !== null && stale.s === state;
  const done = !!state?.ok && state.ok !== "sent";
  const onCodeStep = !changing && (state?.values?.step === "code" || (!!sentTo && !state));
  const codeEmail = v("email") || sentTo || "";
  const canAdd = emails.length < max;

  return (
    <section className="card">
      <h2 className="mb-1 flex items-center gap-2 font-semibold"><Mail className="size-5 text-brand-700" /> {heading}</h2>
      <p className="mb-3 text-sm text-slate-600">
        If you forget your password, a 6-digit code is sent to your confirmed recovery email. Only you and the committee admins can see these.
      </p>

      {emails.length > 0 && (
        <ul className="mb-3 space-y-2">
          {emails.map((e) => (
            <li key={e.email} className="rounded-2xl border border-slate-200 p-3">
              <p className="font-semibold break-all">{e.masked}</p>
              <div className="mt-1">
                {e.confirmed
                  ? <span className="badge inline-flex items-center gap-1 bg-emerald-50 text-emerald-800"><CircleCheck className="size-3.5" /> Confirmed</span>
                  : <span className="badge inline-flex items-center gap-1 bg-accent-50 text-accent-700"><Clock className="size-3.5" /> Not confirmed yet</span>}
              </div>
              {!e.confirmed && !codesOn && (
                <p className="mt-1 text-xs text-slate-500">You will confirm it with a code once the committee switches on email codes.</p>
              )}
              {(!e.confirmed && codesOn && !onCodeStep) || emails.length > 1 ? (
                <div className="mt-2 flex flex-wrap gap-2">
                  {!e.confirmed && codesOn && !onCodeStep && (
                    <form action={action}>
                      <input type="hidden" name="op" value="send" />
                      <input type="hidden" name="email" value={e.email} />
                      <button disabled={pending} className="btn-secondary btn-sm">{pending ? "Sending…" : "Confirm with code"}</button>
                    </form>
                  )}
                  {emails.length > 1 && (
                    <ActionButton action={removeRecoveryEmail} fields={{ email: e.email }} label="Remove"
                      icon={<Trash2 className="size-4" />} className="btn-secondary btn-sm text-heart-600" />
                  )}
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      {done ? <FormMessage state={state} /> : onCodeStep ? (
        <form key={key} action={action} className="space-y-3">
          <p className="text-sm text-slate-600">We sent a 6-digit code to <b>{codeEmail}</b>.</p>
          <p className="rounded-xl bg-accent-50 px-3 py-2 text-sm font-semibold text-accent-700">Not in your inbox? Open the Spam folder. If it is there, tap &ldquo;Not spam&rdquo;.</p>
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
      ) : canAdd && (adding || emails.length === 0 || (!changing && state?.error)) ? (
        <form key={key} action={action} className="space-y-3">
          <input type="hidden" name="op" value="send" />
          <label className="label" htmlFor="new_email">{emails.length ? "Another recovery email" : "Your Gmail / email"}</label>
          <input id="new_email" name="email" type="email" required maxLength={120} autoComplete="email" inputMode="email" className="input"
            placeholder="yourname@gmail.com" defaultValue={v("email")} />
          <FormMessage state={!changing && state?.error ? { error: state.error } : undefined} />
          <button disabled={pending} className="btn-secondary w-full">
            {pending ? (codesOn ? "Sending code…" : "Saving…") : codesOn ? "Send code" : "Save email"}
          </button>
        </form>
      ) : canAdd ? (
        <button type="button" onClick={() => setAdding(true)} className="btn-secondary w-full">
          <MailPlus className="size-5" /> Add another recovery email
        </button>
      ) : (
        !onCodeStep && <p className="text-xs text-slate-500">You can keep {max} recovery emails. Remove one to add a different one.</p>
      )}
      {!onCodeStep && state?.error && changing === false && !canAdd && <FormMessage state={{ error: state.error }} />}
    </section>
  );
}
