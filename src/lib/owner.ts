import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getMe } from "./auth";
import { createAdminClient } from "./supabase/admin";
import { sendPush } from "./push";

/*
 * The owner (technical administrator).
 * Everything about the owner lives in a private part of the database that only
 * this server can read (with the secret key). Admins never see any of it.
 */

const COOKIE = "pc_o";
const SESSION_MINUTES = 30;

export type OwnerState = {
  is_owner: boolean;
  has_passcode: boolean;
  locked: boolean;
  export_password_set: boolean;
  export_plain: boolean;
  maintenance: boolean;
};

export async function isOwner(userId: string | null | undefined) {
  if (!userId) return false;
  const { data } = await createAdminClient().rpc("sys_is_owner", { p: userId });
  return data === true;
}

export async function ownerState(userId: string) {
  const { data } = await createAdminClient().rpc("sys_owner_state", { p_owner: userId });
  return data as OwnerState;
}

export async function ownerLog(ownerId: string, action: string, detail?: string) {
  await createAdminClient().rpc("sys_owner_log", { p_owner: ownerId, p_action: action, p_detail: detail ?? null });
}

/** Quiet alert to the owner's phone. Never throws. */
export async function alertOwner(title: string, body: string) {
  try {
    const { data } = await createAdminClient().rpc("sys_owner_ids");
    const ids = ((data ?? []) as unknown[]).map(String).filter(Boolean);
    if (ids.length) await sendPush({ userIds: ids }, { title, body, url: "/owner", tag: `owner-${Date.now()}` });
  } catch (e) {
    console.error("[owner alert]", e);
  }
}

/* ------------------------- Owner console session ------------------------- */

function key() {
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) throw new Error("SUPABASE_SECRET_KEY is not set");
  return createHmac("sha256", "pazhanjana-owner-session").update(secret).digest();
}

function sign(value: string) {
  return createHmac("sha256", key()).update(value).digest("base64url");
}

export async function startOwnerSession(userId: string) {
  const exp = Date.now() + SESSION_MINUTES * 60_000;
  const value = `${userId}.${exp}`;
  (await cookies()).set(COOKIE, `${value}.${sign(value)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: SESSION_MINUTES * 60,
  });
}

export async function endOwnerSession() {
  (await cookies()).delete(COOKIE);
}

async function sessionValid(userId: string) {
  const raw = (await cookies()).get(COOKIE)?.value ?? "";
  const [uid, exp, sig] = raw.split(".");
  if (!uid || !exp || !sig || uid !== userId || Number(exp) < Date.now()) return false;
  const expected = Buffer.from(sign(`${uid}.${exp}`));
  const given = Buffer.from(sig);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/**
 * For owner pages. Anyone who is not the owner gets a normal "page not found",
 * so the console looks like it doesn't exist.
 */
export async function ownerGate() {
  const me = await getMe();
  if (!me.user || !(await isOwner(me.user.id))) notFound();
  const state = await ownerState(me.user.id);
  const unlocked = state.has_passcode && (await sessionValid(me.user.id));
  return { ...me, user: me.user, state, unlocked };
}

/** For owner actions: must be the owner AND have unlocked the console with the passcode */
export async function requireOwner() {
  const gate = await ownerGate();
  if (!gate.unlocked) redirect("/owner");
  return gate;
}
