import "server-only";
import nodemailer from "nodemailer";
import { APP_NAME } from "./config";
import { createAdminClient } from "./supabase/admin";

/** Emails go out from the committee's own Gmail when these two are set in Vercel (free, reaches everyone) */
function gmail() {
  const user = process.env.GMAIL_USER?.trim();
  const pass = process.env.GMAIL_APP_PASSWORD?.replace(/\s/g, ""); // Google shows it with spaces
  return user && pass ? { user, pass } : null;
}

/** Email is switched on when Gmail, or a Resend key and a "from" address, are set */
export function emailEnabled() {
  return !!gmail() || (!!process.env.RESEND_API_KEY && !!process.env.EMAIL_FROM);
}

/**
 * Email codes can reach EVERY resident only from Gmail, or after our own domain is verified in Resend.
 * With the test sender (onboarding@resend.dev) Resend only delivers to the account owner,
 * so confirming the email at registration stays off until one of the two is ready.
 */
export function emailForAll() {
  return !!gmail() || emailEnabled() && !/@resend\.dev>?\s*$/i.test(process.env.EMAIL_FROM ?? "");
}

/** Remembers (on this phone only, for 15 minutes) which email the code was sent to at registration */
export const VERIFY_COOKIE = "pc_ve";

export function maskEmail(email: string) {
  const [name, domain] = email.split("@");
  if (!domain) return "your email";
  const shown = name.length <= 2 ? name[0] : name.slice(0, 2);
  return `${shown}${"•".repeat(Math.max(3, name.length - 2))}@${domain}`;
}

/** Sends the 6-digit code. Returns true if the email service accepted it. */
export async function sendCodeEmail(to: string, code: string, purpose: "verify" | "reset") {
  if (!emailEnabled()) return false;
  const title = purpose === "verify" ? "Confirm your recovery email" : "Reset your password";
  const line = purpose === "verify"
    ? `Use this code to confirm this email for your ${APP_NAME} account.`
    : `Someone (hopefully you) asked to reset your ${APP_NAME} password. Use this code:`;
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:420px;margin:auto;padding:24px;background:#F5F0E8;border-radius:16px;color:#2A261E">
      <h2 style="margin:0 0 12px;color:#475430">${title}</h2>
      <p style="margin:0 0 16px">${line}</p>
      <p style="font-size:32px;font-weight:bold;letter-spacing:8px;margin:0 0 16px;color:#333D23">${code}</p>
      <p style="margin:0;font-size:13px;color:#6B6356">It works for 10 minutes, only once. Never share this code with anyone —
      the committee will never ask for it. If you didn't ask for this, ignore this email.</p>
    </div>`;
  const subject = `${code} is your ${APP_NAME} code`;
  const plain = `${title}\n\n${line}\n\n${code}\n\nIt works for 10 minutes, only once. Never share this code.`;
  const account = gmail();
  if (account) {
    try {
      const port = Number(process.env.SMTP_PORT ?? 465);
      const mail = nodemailer.createTransport({
        host: process.env.SMTP_HOST ?? "smtp.gmail.com", port, secure: port === 465, auth: account,
        connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 12000,
      });
      // Plain and short on purpose: from a normal Gmail address, a designed "confirm your email" message
      // looks like a fake one, and Google puts it in the spam folder.
      await mail.sendMail({
        from: { name: APP_NAME, address: account.user }, to,
        subject: purpose === "verify" ? `Your ${APP_NAME} registration` : `Your ${APP_NAME} login`,
        text: [
          "Hello,", "",
          `Your ${APP_NAME} code is ${code}`, "",
          `Type it on the ${purpose === "verify" ? "page where you added this email" : "Forgot password page"} within 10 minutes. Please keep it to yourself.`, "",
          "If you did not ask for this, you can ignore this email.", "",
          "Thank you,", APP_NAME,
        ].join("\n"),
      });
      return true;
    } catch (e) {
      console.error("[email]", e instanceof Error ? e.message : "gmail failed");
      return false;
    }
  }
  try {
    const res = await fetch(process.env.RESEND_API_URL ?? "https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM,
        to: [to],
        subject,
        html,
        text: plain,
      }),
    });
    if (!res.ok) console.error("[email]", res.status, await res.text());
    return res.ok;
  } catch (e) {
    console.error("[email]", e);
    return false;
  }
}

export function readEmail(value: FormDataEntryValue | null) {
  const email = String(value ?? "").trim().toLowerCase();
  if (email.length > 120 || !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(email)) return null;
  return email;
}

export type RecoveryEmail = { email: string; confirmed: boolean };
export const MAX_RECOVERY_EMAILS = 2;

/** A person's recovery emails (oldest first). SERVER ONLY — call after checking who is asking. */
export async function recoveryEmails(userId: string): Promise<RecoveryEmail[]> {
  const { data } = await createAdminClient().rpc("sys_recovery_emails", { p_user: userId });
  return ((data ?? []) as RecoveryEmail[]).filter((r) => r && typeof r.email === "string");
}

/** Saves a recovery email. confirmed = the person typed the code sent to it. */
export async function addRecoveryEmail(userId: string, email: string, confirmed: boolean): Promise<"ok" | "exists" | "full" | "error"> {
  const { data, error } = await createAdminClient().rpc("sys_recovery_email_add", { p_user: userId, p_email: email, p_confirmed: confirmed });
  if (error) { console.error("[recovery]", error.message); return "error"; }
  return data === "ok" || data === "exists" || data === "full" ? data : "error";
}

/** Recovery emails ready to show to their OWN person (masked) */
export async function shownRecoveryEmails(userId: string) {
  return (await recoveryEmails(userId)).map((r) => ({ email: r.email, masked: maskEmail(r.email), confirmed: r.confirmed }));
}
