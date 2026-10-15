"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireFamilyEditor, requireMember } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { mobileTakenMessage, nameTakenMessage, optionalText, readHousehold, readMember, UUID_RE, fail } from "@/lib/validate";
import type { FormState, Member } from "@/lib/types";
import { readPeopleFiles, savePeopleFiles } from "@/lib/people-files";
import { readFaceVec, saveFacePrint } from "@/lib/face-prints";
import { syncProfileName } from "@/lib/name-sync";

function uuidOrNull(fd: FormData, key: string) {
  const v = optionalText(fd, key, 40);
  return v && UUID_RE.test(v) ? v : null;
}

function isAdminContext(fd: FormData, role: string) {
  return role === "admin" && fd.get("context") === "admin";
}

/** Add or update a house. Residents: only their own. Admins: any. (Enforced by the database too.) */
export async function saveHousehold(_: FormState, fd: FormData): Promise<FormState> {
  const { supabase, user, profile } = await requireMember();
  const parsed = readHousehold(fd);
  if (!parsed.data) return fail(fd, parsed.error!);

  const adminCtx = isAdminContext(fd, profile.role);
  const householdId = uuidOrNull(fd, "household_id");

  let savedId: string | undefined;
  let error: { code?: string; message: string } | null = null;

  if (householdId) {
    const res = await supabase.from("households").update(parsed.data).eq("id", householdId).select("id").maybeSingle();
    error = res.error;
    savedId = res.data?.id;
    if (!error && !savedId) return fail(fd, "You are not allowed to change this house.");
  } else {
    const owner_id = adminCtx ? uuidOrNull(fd, "owner_id") : user.id;
    if (!owner_id) return fail(fd, "Missing house owner.");
    const res = await supabase.from("households").insert({ ...parsed.data, owner_id }).select("id").single();
    error = res.error;
    savedId = res.data?.id;
  }

  if (error) {
    if (error.code === "23505" && error.message.includes("house_number"))
      return fail(fd, `House number ${parsed.data.house_number ?? ""} is already registered. Please contact the admin.`);
    if (error.code === "23505") return fail(fd, "This family already has a house registered.");
    return fail(fd, "Could not save. Please try again.");
  }

  revalidatePath("/home", "layout");
  revalidatePath("/admin", "layout");
  redirect(adminCtx ? `/admin/households/${savedId}` : "/home");
}

/** Add or update a family member (a face photo for everyone, work details for 18+) */
export async function saveMember(_: FormState, fd: FormData): Promise<FormState> {
  const { supabase, user, profile, waiting } = await requireFamilyEditor();
  // People still waiting for approval add their family with full server-side checks (their own house only)
  const db = waiting ? createAdminClient() : supabase;
  const parsed = readMember(fd);
  if (!parsed.data) return fail(fd, parsed.error!);
  const files = await readPeopleFiles(fd);
  if ("error" in files) return fail(fd, files.error);

  const adminCtx = !waiting && isAdminContext(fd, profile.role);
  const memberId = uuidOrNull(fd, "member_id");

  // Residents always add to THEIR OWN house (we never trust the form for this)
  let householdId: string | null;
  if (adminCtx) {
    householdId = uuidOrNull(fd, "household_id");
  } else {
    const { data } = await db.from("households").select("id").eq("owner_id", user.id).maybeSingle();
    householdId = data?.id ?? null;
  }
  if (!householdId) return fail(fd, "Please add your house details first.");

  let existing: Member | null = null;
  if (memberId) {
    const { data } = await db.from("members").select("*").eq("id", memberId).eq("household_id", householdId).maybeSingle<Member>();
    if (!data) return fail(fd, "You are not allowed to change this member.");
    existing = data;
  }
  // A photo is optional for family members (only the person who registers must add one, at registration)

  // While waiting: no more people than the family size they gave
  if (waiting && !existing) {
    const [{ data: h }, { count }] = await Promise.all([
      db.from("households").select("family_size").eq("id", householdId).maybeSingle(),
      db.from("members").select("id", { count: "exact", head: true }).eq("household_id", householdId),
    ]);
    if (!h?.family_size) return fail(fd, "Please enter how many people live in your family first.");
    if ((count ?? 0) >= h.family_size)
      return fail(fd, `You have already added all ${h.family_size} members. If more people live in your family, increase the family size first.`);
  }

  let saved: Member | null = null;
  if (existing) {
    const { data, error } = await db
      .from("members").update(parsed.data).eq("id", existing.id).eq("household_id", householdId)
      .select("*").maybeSingle<Member>();
    if (error) return fail(fd, mobileTakenMessage(error) ?? nameTakenMessage(error) ?? "Could not save. Please try again.");
    saved = data;
  } else {
    const { data, error } = await db.from("members").insert({ ...parsed.data, household_id: householdId })
      .select("*").single<Member>();
    if (error) return fail(fd, mobileTakenMessage(error) ?? nameTakenMessage(error) ?? "Could not save. Please try again.");
    saved = data;
  }
  if (!saved) return fail(fd, "You are not allowed to change this member.");

  const up = await savePeopleFiles(saved, files);
  if ("error" in up) return fail(fd, up.error ?? "Could not save the photo.");
  if (files.photo) await saveFacePrint(saved.id, readFaceVec(fd));
  // the same person as a login account? keep the name the same there too
  if (existing && saved.full_name !== existing.full_name) await syncProfileName(saved.mobile, saved.full_name);

  revalidatePath("/home", "layout");
  revalidatePath("/admin", "layout");
  redirect(adminCtx ? `/admin/households/${householdId}` : waiting ? "/pending/family" : "/home/members");
}

export async function deleteMember(_: FormState, fd: FormData): Promise<FormState> {
  const { supabase, user, profile, waiting } = await requireFamilyEditor();
  const db = waiting ? createAdminClient() : supabase;
  const memberId = uuidOrNull(fd, "member_id");
  if (!memberId) return fail(fd, "Member not found.");

  if (waiting) { // only someone in my own house
    const { data: mine } = await db.from("members").select("id, households!inner(owner_id)").eq("id", memberId).eq("households.owner_id", user.id).maybeSingle();
    if (!mine) return fail(fd, "Could not remove this member.");
  }
  const { data, error } = await db.from("members").delete().eq("id", memberId).select("household_id").maybeSingle();
  if (error || !data) return fail(fd, "Could not remove this member.");

  revalidatePath("/home", "layout");
  revalidatePath("/admin", "layout");
  redirect(!waiting && isAdminContext(fd, profile.role) ? `/admin/households/${data.household_id}` : waiting ? "/pending/family" : "/home/members");
}

/** Change "how many people live in my family" (also while waiting for approval) */
export async function saveFamilySize(_: FormState, fd: FormData): Promise<FormState> {
  const { supabase, user, waiting } = await requireFamilyEditor();
  const n = Number(String(fd.get("family_size") ?? "").trim());
  if (!Number.isInteger(n) || n < 1 || n > 20) return fail(fd, "Please enter a number from 1 to 20.");
  const db = waiting ? createAdminClient() : supabase;
  const { data, error } = await db.from("households").update({ family_size: n }).eq("owner_id", user.id).select("id").maybeSingle();
  if (error || !data) return fail(fd, "Could not save. Please try again.");
  revalidatePath("/home", "layout");
  revalidatePath("/pending", "layout");
  revalidatePath("/admin", "layout");
  return { ok: "Saved ✓" };
}
