"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { fail, readMobile, MOBILE_ERROR, text, UUID_RE } from "@/lib/validate";
import type { FormState } from "@/lib/types";

const HOURS = new Set([24, 48, 168]);

function friendly(message: string) {
  if (message.includes("ALREADY_REGISTERED")) return "This mobile number is already registered in the app.";
  if (message.includes("TOO_MANY_INVITES")) return "Too many unused codes. Cancel some old ones first.";
  if (message.includes("INVALID_MOBILE")) return MOBILE_ERROR;
  if (message.includes("NOT_ALLOWED")) return "Only admins can do this.";
  return "Could not make a code. Please try again.";
}

/** Makes a one-time code for one family. The code is shown once and never stored in readable form. */
export async function createInvite(_: FormState, fd: FormData): Promise<FormState> {
  const { supabase } = await requireAdmin();
  const label = text(fd, "label", 80);
  const mobile = readMobile(fd, "mobile");
  const hours = Number(fd.get("hours"));
  if (label.length < 2) return fail(fd, "Please write the family or person's name.");
  if (!mobile) return fail(fd, MOBILE_ERROR);
  if (!HOURS.has(hours)) return fail(fd, "Please choose how long the code works.");

  const { data, error } = await supabase
    .rpc("create_invite", { p_label: label, p_mobile: mobile, p_hours: hours })
    .single<{ code: string; expires_at: string }>();
  if (error || !data) return fail(fd, friendly(error?.message ?? ""));
  revalidatePath("/admin/invites");
  return { ok: "created", values: { code: data.code, expires_at: data.expires_at, label, mobile, __t: String(Date.now()) } };
}

export async function revokeInvite(_: FormState, fd: FormData): Promise<FormState> {
  const { supabase } = await requireAdmin();
  const id = String(fd.get("id") ?? "");
  if (!UUID_RE.test(id)) return fail(fd, "Not found.");
  const { error } = await supabase.rpc("revoke_invite", { p_id: id });
  if (error) return fail(fd, "Could not cancel. Please try again.");
  revalidatePath("/admin/invites");
  return { ok: "Cancelled" };
}
