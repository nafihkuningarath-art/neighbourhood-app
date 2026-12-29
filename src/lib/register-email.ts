import "server-only";
import { createHmac, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

/*
 * Confirming the email DURING registration (there is no account yet, so nothing is saved in the database).
 * 1. A 6-digit code is emailed. This phone keeps a signed note about it (never the code itself).
 * 2. The right code turns it into a signed "this email is confirmed" note, which registration checks.
 * The notes are signed by the server, so they can't be made up or changed.
 */
const SENT = "pc_rc", PROOF = "pc_rp";
const CODE_MINUTES = 10, PROOF_MINUTES = 120;

function sign(text: string) {
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) throw new Error("SUPABASE_SECRET_KEY is not set");
  return createHmac("sha256", createHmac("sha256", "pc-register-email").update(secret).digest()).update(text).digest("base64url");
}

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

async function write(name: string, note: object, minutes: number) {
  const body = Buffer.from(JSON.stringify({ ...note, exp: Date.now() + minutes * 60_000 })).toString("base64url");
  (await cookies()).set(name, `${body}.${sign(`${name}.${body}`)}`, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: minutes * 60, path: "/",
  });
}

async function read(name: string): Promise<Record<string, unknown> | null> {
  const [body, sig] = ((await cookies()).get(name)?.value ?? "").split(".");
  if (!body || !sig || !same(sig, sign(`${name}.${body}`))) return null;
  try {
    const note = JSON.parse(Buffer.from(body, "base64url").toString()) as Record<string, unknown>;
    return typeof note.exp === "number" && note.exp > Date.now() ? note : null;
  } catch {
    return null;
  }
}

export const newCode = () => String(randomInt(0, 1_000_000)).padStart(6, "0");

export async function rememberCode(email: string, code: string) {
  const id = randomUUID();
  await write(SENT, { email, id, hash: sign(`${id}.${email}.${code}`) }, CODE_MINUTES);
}

/** The code sent to this email from this phone, if it still works */
export async function sentCode(email: string) {
  const note = await read(SENT);
  if (!note || note.email !== email || typeof note.id !== "string" || typeof note.hash !== "string") return null;
  const { id, hash } = note as { id: string; hash: string };
  return { id, matches: (code: string) => same(hash, sign(`${id}.${email}.${code}`)) };
}

export async function markConfirmed(email: string) {
  await write(PROOF, { email }, PROOF_MINUTES);
  (await cookies()).delete(SENT);
}

export async function isConfirmed(email: string) {
  return (await read(PROOF))?.email === email;
}

export async function forgetConfirmed() {
  (await cookies()).delete(PROOF);
}
