"use client";

import { useActionState } from "react";
import { KeyRound, Lock, RefreshCw, ShieldCheck, Users } from "lucide-react";
import { changePasscode, setExportPassword, setExportPlain, setupPasscode, sharedCodeOff, sharedCodeOn, unlockOwner } from "@/app/actions/owner";
import { FormMessage } from "../FormMessage";
import { PasswordInput } from "../PasswordInput";

export function UnlockForm() {
  const [state, action, pending] = useActionState(unlockOwner, undefined);
  return (
    <form action={action} className="space-y-4">
      <div>
        <label className="label" htmlFor="passcode">Owner passcode</label>
        <PasswordInput id="passcode" name="passcode" autoComplete="off" required autoFocus />
      </div>
      <FormMessage state={state} />
      <button disabled={pending} className="btn-primary w-full"><Lock className="size-5" /> {pending ? "Checking…" : "Open console"}</button>
    </form>
  );
}

export function SetupForm() {
  const [state, action, pending] = useActionState(setupPasscode, undefined);
  return (
    <form action={action} className="space-y-4">
      <p className="text-sm text-slate-600">
        First time here. Choose an owner passcode (at least 10 characters). It is different from your login password.
        Keep it only in your head or a password manager.
      </p>
      <div>
        <label className="label" htmlFor="passcode">New owner passcode</label>
        <PasswordInput id="passcode" name="passcode" autoComplete="new-password" required minLength={10} />
      </div>
      <div>
        <label className="label" htmlFor="confirm">Type it again</label>
        <PasswordInput id="confirm" name="confirm" autoComplete="new-password" required minLength={10} />
      </div>
      <FormMessage state={state} />
      <button disabled={pending} className="btn-primary w-full"><ShieldCheck className="size-5" /> {pending ? "Saving…" : "Save passcode"}</button>
    </form>
  );
}

export function ChangePasscodeForm() {
  const [state, action, pending] = useActionState(changePasscode, undefined);
  return (
    <form action={action} className="space-y-3">
      <PasswordInput name="current" placeholder="Current passcode" autoComplete="off" required aria-label="Current passcode" />
      <PasswordInput name="passcode" placeholder="New passcode (10+ characters)" autoComplete="new-password" required minLength={10} aria-label="New passcode" />
      <PasswordInput name="confirm" placeholder="New passcode again" autoComplete="new-password" required minLength={10} aria-label="New passcode again" />
      <FormMessage state={state} />
      <button disabled={pending} className="btn-secondary w-full"><KeyRound className="size-5" /> {pending ? "Saving…" : "Change passcode"}</button>
    </form>
  );
}

export function ExportPasswordForm({ isSet, isPlain }: { isSet: boolean; isPlain: boolean }) {
  const [state, action, pending] = useActionState(setExportPassword, undefined);
  const [plainState, plainAction, plainPending] = useActionState(setExportPlain, undefined);
  return (
    <div className="space-y-3">
      <form action={plainAction} className="space-y-1.5">
        <input type="hidden" name="on" value={isPlain ? "false" : "true"} />
        <button disabled={plainPending} className={isPlain ? "btn-secondary w-full" : "btn-primary w-full"}>
          {plainPending ? "Saving…" : isPlain ? "Turn the password back on" : "Turn the password OFF (plain file for Google Sheets)"}
        </button>
        {!isPlain && <p className="text-xs text-slate-500">Anyone who is an admin can then download everyone&apos;s details with one tap. Every download is still logged and you get an alert.</p>}
        <FormMessage state={plainState} />
      </form>
      <form action={action} className="space-y-3">
        <PasswordInput name="password" placeholder={isSet ? "New export password" : "Export password (8+ characters)"} autoComplete="new-password" required minLength={8} aria-label="Export password" />
        <PasswordInput name="confirm" placeholder="Type it again" autoComplete="new-password" required minLength={8} aria-label="Export password again" />
        <button disabled={pending} className="btn-primary w-full"><KeyRound className="size-5" /> {isSet ? "Change export password" : "Turn on downloads"}</button>
      </form>
      {isSet && (
        <form action={action}>
          <input type="hidden" name="off" value="true" />
          <button disabled={pending} className="btn-secondary w-full text-heart-600">Turn off downloads for admins</button>
        </form>
      )}
      <FormMessage state={state} />
    </div>
  );
}

/** Owner: turn the shared registration code on (new random code) or off */
export function SharedCodeForm({ active }: { active: boolean }) {
  const [state, action, pending] = useActionState(sharedCodeOn, undefined);
  const [offState, off, turningOff] = useActionState(sharedCodeOff, undefined);
  return (
    <div className="space-y-3">
      <form action={action} className="flex gap-2">
        <select name="days" defaultValue="0" className="input" aria-label="How long it works">
          <option value="0">Until I turn it off</option>
          <option value="7">For 7 days</option>
          <option value="14">For 14 days</option>
          <option value="30">For 30 days</option>
          <option value="60">For 60 days</option>
        </select>
        <button disabled={pending} className="btn-primary shrink-0">
          {active ? <RefreshCw className="size-5" /> : <Users className="size-5" />} {pending ? "…" : active ? "New code" : "Turn on"}
        </button>
      </form>
      {active && (
        <form action={off}>
          <button disabled={turningOff} className="btn-secondary w-full text-heart-600">{turningOff ? "Turning off…" : "Turn off shared code"}</button>
        </form>
      )}
      <FormMessage state={offState ?? state} />
    </div>
  );
}
