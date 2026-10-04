"use client";

import { useActionState, useState } from "react";
import { Check, Copy, KeyRound, MessageCircle } from "lucide-react";
import { createInvite } from "@/app/actions/invites";
import { FormMessage } from "./FormMessage";
import { PhoneInput } from "./PhoneInput";
import { useFieldValues } from "./useFieldValues";
import { APP_NAME } from "@/lib/config";

function when(iso: string) {
  const d = new Date(iso);
  const date = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Kolkata" }).format(d);
  const time = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" }).format(d).toLowerCase();
  return `${date}, ${time}`;
}

export function InviteForm({ site }: { site: string }) {
  const [state, action, pending] = useActionState(createInvite, undefined);
  const { key, v } = useFieldValues(state);
  const [copied, setCopied] = useState(false);
  const made = state?.ok === "created" ? state.values : undefined;

  if (made?.code) {
    const message =
      `Your ${APP_NAME} invite code is ${made.code}\n\n` +
      `It works only once, only for your mobile number, until ${when(made.expires_at)}.\n` +
      `Register here: ${site}/register\n\nPlease don't share this code.`;
    const wa = `https://wa.me/${made.mobile}?text=${encodeURIComponent(message)}`;
    return (
      <div className="animate-rise space-y-4 text-center">
        <p className="text-sm text-slate-600">Code for <b>{made.label}</b></p>
        <p className="animate-pop rounded-2xl bg-brand-50 py-4 font-mono text-3xl font-bold tracking-[0.2em] text-brand-800 ring-1 ring-brand-200">
          {made.code}
        </p>
        <p className="text-xs text-slate-500">
          Works once, only for this number, until {when(made.expires_at)}. This code is shown only now. If it&apos;s lost, make a new one.
        </p>
        <div className="grid grid-cols-2 gap-3">
          <a href={wa} target="_blank" rel="noopener noreferrer" className="btn-primary"><MessageCircle className="size-5" /> Send on WhatsApp</a>
          <button type="button" className="btn-secondary"
            onClick={async () => { await navigator.clipboard.writeText(message); setCopied(true); }}>
            {copied ? <Check className="size-5" /> : <Copy className="size-5" />} {copied ? "Copied" : "Copy message"}
          </button>
        </div>
        <a href="/admin/invites" className="block text-sm font-semibold text-brand-700">Make another code</a>
      </div>
    );
  }

  return (
    <form key={key} action={action} className="space-y-4">
      <div>
        <label className="label" htmlFor="label">Family or person&apos;s name</label>
        <input id="label" name="label" required minLength={2} maxLength={80} className="input" defaultValue={v("label")}
          placeholder="e.g. Rose Villa – Ahmed" />
      </div>
      <PhoneInput id="mobile" name="mobile" label="Their mobile number (they must register with this number)" required
        defaultCountry={v("mobile_country")} defaultValue={v("mobile")} />
      <div>
        <label className="label" htmlFor="hours">Code works for</label>
        <select id="hours" name="hours" className="input" defaultValue={v("hours", "48")}>
          <option value="24">1 day</option>
          <option value="48">2 days</option>
          <option value="168">7 days</option>
        </select>
      </div>
      <FormMessage state={state?.ok === "created" ? undefined : state} />
      <button disabled={pending} className="btn-primary w-full"><KeyRound className="size-5" /> {pending ? "Making code…" : "Make invite code"}</button>
    </form>
  );
}

/** Admins: the shared code for everyone (only while the owner has it on), ready to post in the WhatsApp group */
export function SharedCodeShare({ code, until, site }: { code: string; until: string | null; site: string }) {
  const [copied, setCopied] = useState(false);
  const message =
    `${APP_NAME} — register your family\n\n` +
    `1. Open ${site}/register\n` +
    `2. Use your own mobile number\n` +
    `3. Invite code: ${code}\n\n` +
    `The committee will check and approve your account. Please share this only with families in our area.`;
  return (
    <div className="space-y-3 text-center">
      <p className="rounded-2xl bg-surface py-3 font-mono text-2xl font-bold tracking-[0.2em] text-brand-800 ring-1 ring-brand-200">{code}</p>
      <p className="text-xs text-slate-500">One code for every family{until ? `, until ${when(until)}` : ""}. Each new account still needs your approval.</p>
      <div className="grid grid-cols-2 gap-3">
        <a href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer" className="btn-primary">
          <MessageCircle className="size-5" /> Share on WhatsApp
        </a>
        <button type="button" className="btn-secondary"
          onClick={async () => { await navigator.clipboard.writeText(message); setCopied(true); }}>
          {copied ? <Check className="size-5" /> : <Copy className="size-5" />} {copied ? "Copied" : "Copy message"}
        </button>
      </div>
    </div>
  );
}
