"use client";

import { useEffect, useRef, useState } from "react";
import { CircleCheck, Loader2, Mail } from "lucide-react";
import { checkRegisterCode, sendRegisterCode } from "@/app/actions/register-email";
import { FormMessage } from "./FormMessage";

const clean = (v: string) => v.trim().toLowerCase();
const looksRight = (v: string) => /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(clean(v));
const WAIT = 30; // seconds before "Send again"

/** The email in step 1 of registration. mustConfirm: a 6-digit code from the inbox is needed before Next works. */
export function RegisterEmail({ mustConfirm }: { mustConfirm: boolean }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [confirmed, setConfirmed] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState<"" | "send" | "check">("");
  const [error, setError] = useState("");
  const [wait, setWait] = useState(0);
  const now = clean(email);
  const ok = !!now && confirmed === now;
  const waitingCode = !ok && !!sentTo && sentTo === now;

  // "Next" stays closed until the email is confirmed
  useEffect(() => {
    inputRef.current?.setCustomValidity(!mustConfirm || ok || !looksRight(email) ? "" : waitingCode
      ? "Please type the 6-digit code we sent to this email." : "Please confirm this email first. Tap Send code.");
  }, [mustConfirm, ok, waitingCode, email]);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  async function send() {
    if (!looksRight(email)) { setError("Please type a correct email address first."); inputRef.current?.focus(); return; }
    setBusy("send"); setError(""); setCode("");
    try {
      const r = await sendRegisterCode(now);
      if (r.status === "confirmed") setConfirmed(now);
      else if (r.status === "sent") { setSentTo(now); setWait(WAIT); }
      else if (r.status === "error") setError(r.error);
    } catch {
      setError("Could not connect. Please check the internet and try again.");
    } finally { setBusy(""); }
  }

  async function check(value: string) {
    setBusy("check"); setError("");
    try {
      const r = await checkRegisterCode(now, value);
      if (r.status === "confirmed") setConfirmed(now);
      else if (r.status === "error") { setError(r.error); setCode(""); if (r.again) { setSentTo(""); setWait(0); } }
    } catch {
      setError("Could not connect. Please check the internet and try again.");
    } finally { setBusy(""); }
  }

  return (
    <div>
      <label className="label" htmlFor="email">Gmail / email (recovery email)</label>
      <input ref={inputRef} id="email" name="email" type="email" required maxLength={120} autoComplete="email" inputMode="email"
        className="input" placeholder="yourname@gmail.com" value={email} readOnly={!!busy}
        onChange={(e) => { setEmail(e.target.value); setError(""); }} />

      {mustConfirm && ok && (
        <p role="status" className="mt-2 flex items-center gap-1.5 text-sm font-semibold text-emerald-800"><CircleCheck className="size-4" /> Email confirmed</p>
      )}
      {mustConfirm && !ok && !waitingCode && (
        <button type="button" onClick={send} disabled={!!busy} className="btn-secondary mt-2 w-full">
          {busy === "send" ? <Loader2 className="size-5 animate-spin" /> : <Mail className="size-5" />} {busy === "send" ? "Sending…" : "Send code to this email"}
        </button>
      )}
      {mustConfirm && waitingCode && (
        <div className="mt-3 rounded-2xl border border-white/80 bg-white/60 p-4">
          <label className="label" htmlFor="email_code">6-digit code</label>
          <p className="mb-3 text-sm text-slate-600">We sent it to <b className="break-all">{sentTo}</b>. Open your email and type the code here.</p>
          <p className="mb-3 rounded-xl bg-accent-50 px-3 py-2 text-sm font-semibold text-accent-700">Not in your inbox? Open the Spam folder. If it is there, tap &ldquo;Not spam&rdquo;.</p>
          <input id="email_code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} disabled={!!busy}
            className="input text-center font-mono text-2xl tracking-[0.5em]" placeholder="••••••"
            onChange={(e) => { const v = e.target.value.replace(/\D/g, "").slice(0, 6); setCode(v); setError(""); if (v.length === 6) void check(v); }} />
          <button type="button" onClick={send} disabled={!!busy || wait > 0} className="mt-3 w-full text-center text-sm font-semibold text-brand-700 disabled:text-slate-400">
            {busy === "check" ? "Checking…" : busy === "send" ? "Sending…" : wait > 0 ? `Send again in ${wait} seconds` : "No code? Send again"}
          </button>
        </div>
      )}
      {error && <div className="mt-2"><FormMessage state={{ error }} /></div>}

      <p className="mt-2 text-xs text-slate-500">
        If you forget your password, a code comes here. Please check the spelling. No email? Use a family member&apos;s Gmail.
        You can add one more email later in My account.
      </p>
    </div>
  );
}
