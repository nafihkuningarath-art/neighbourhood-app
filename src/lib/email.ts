import "server-only";

/** Email is switched on only when a Resend key and a "from" address are set (free plan is enough) */
export function emailEnabled() {
  return !!process.env.RESEND_API_KEY && !!process.env.EMAIL_FROM;
}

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
    ? "Use this code to confirm this email for your Pazhanjana Care account."
    : "Someone (hopefully you) asked to reset your Pazhanjana Care password. Use this code:";
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:420px;margin:auto;padding:24px;background:#F5F0E8;border-radius:16px;color:#2A261E">
      <h2 style="margin:0 0 12px;color:#475430">${title}</h2>
      <p style="margin:0 0 16px">${line}</p>
      <p style="font-size:32px;font-weight:bold;letter-spacing:8px;margin:0 0 16px;color:#333D23">${code}</p>
      <p style="margin:0;font-size:13px;color:#6B6356">It works for 10 minutes, only once. Never share this code with anyone —
      the committee will never ask for it. If you didn't ask for this, ignore this email.</p>
    </div>`;
  try {
    const res = await fetch(process.env.RESEND_API_URL ?? "https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM,
        to: [to],
        subject: `${code} is your Pazhanjana Care code`,
        html,
        text: `${title}\n\n${line}\n\n${code}\n\nIt works for 10 minutes, only once. Never share this code.`,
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
