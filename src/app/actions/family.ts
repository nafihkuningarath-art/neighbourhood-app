"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireMember } from "@/lib/auth";
import { mobileTakenMessage, optionalText, readHousehold, readMember, UUID_RE, fail } from "@/lib/validate";
import type { FormState, Member } from "@/lib/types";
import { readPeopleFiles, savePeopleFiles } from "@/lib/people-files";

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

/** Add or update a family member (with photo for everyone, ID proof for 18+) */
export async function saveMember(_: FormState, fd: FormData): Promise<FormState> {
  const { supabase, user, profile } = await requireMember();
  const parsed = readMember(fd);
  if (!parsed.data) return fail(fd, parsed.error!);
  const files = await readPeopleFiles(fd);
  if ("error" in files) return fail(fd, files.error);

  const adminCtx = isAdminContext(fd, profile.role);
  const memberId = uuidOrNull(fd, "member_id");

  // Residents always add to THEIR OWN house (we never trust the form for this)
  let householdId: string | null;
  if (adminCtx) {
    householdId = uuidOrNull(fd, "household_id");
  } else {
    const { data } = await supabase.from("households").select("id").eq("owner_id", user.id).maybeSingle();
    householdId = data?.id ?? null;
  }
  if (!householdId) return fail(fd, "Please add your house details first.");

  let existing: Member | null = null;
  if (memberId) {
    const { data } = await supabase.from("members").select("*").eq("id", memberId).eq("household_id", householdId).maybeSingle<Member>();
    if (!data) return fail(fd, "You are not allowed to change this member.");
    existing = data;
  }
  if (!files.photo && !existing?.photo_path) return fail(fd, "Please add a clear photo of this person.");
  if (parsed.needsId && !files.id && !existing?.id_path) return fail(fd, "Please add a photo of the ID proof (age 5 and above).");

  let saved: Member | null = null;
  if (existing) {
    const { data, error } = await supabase
      .from("members").update(parsed.data).eq("id", existing.id).eq("household_id", householdId)
      .select("*").maybeSingle<Member>();
    if (error) return fail(fd, mobileTakenMessage(error) ?? "Could not save. Please try again.");
    saved = data;
  } else {
    const { data, error } = await supabase.from("members").insert({ ...parsed.data, household_id: householdId })
      .select("*").single<Member>();
    if (error) return fail(fd, mobileTakenMessage(error) ?? "Could not save. Please try again.");
    saved = data;
  }
  if (!saved) return fail(fd, "You are not allowed to change this member.");

  const up = await savePeopleFiles(saved, files);
  if ("error" in up) return fail(fd, up.error ?? "Could not save the photo.");

  revalidatePath("/home", "layout");
  revalidatePath("/admin", "layout");
  redirect(adminCtx ? `/admin/households/${householdId}` : "/home/members");
}

export async function deleteMember(_: FormState, fd: FormData): Promise<FormState> {
  const { supabase, profile } = await requireMember();
  const memberId = uuidOrNull(fd, "member_id");
  if (!memberId) return fail(fd, "Member not found.");

  const { data, error } = await supabase.from("members").delete().eq("id", memberId).select("household_id").maybeSingle();
  if (error || !data) return fail(fd, "Could not remove this member.");

  revalidatePath("/home", "layout");
  revalidatePath("/admin", "layout");
  redirect(isAdminContext(fd, profile.role) ? `/admin/households/${data.household_id}` : "/home/members");
}
