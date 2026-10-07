import "server-only";
import { createAdminClient } from "./supabase/admin";
import { readPeopleFiles, savePeopleFiles, type PeopleFiles } from "./people-files";
import { mobileTakenMessage, nameTakenMessage, readHousehold, readMember, type HouseholdInput, type MemberInput } from "./validate";
import { readFaceVec, saveFacePrint } from "./face-prints";
import type { Member } from "./types";

export type RegistrationDetails = { house: HouseholdInput; self: MemberInput; files: PeopleFiles; faceVec: number[] | null };

/**
 * Checks the "About you" + "Your house" parts of registration.
 * Returns which step to send them back to if something is missing.
 */
export async function readRegistrationDetails(fd: FormData):
  Promise<{ data: RegistrationDetails } | { error: string; step: number }> {
  const forMember = new FormData();
  for (const [k, v] of fd.entries()) forMember.append(k, v);
  forMember.delete("mobile"); // their own number comes from the account
  forMember.delete("mobile_country");

  const self = readMember(forMember);
  if (!self.data) return { error: self.error!, step: 1 };
  const files = await readPeopleFiles(fd);
  if ("error" in files) return { error: files.error, step: 1 };
  if (!files.photo) return { error: "Please add a clear photo or selfie of yourself.", step: 1 };

  const house = readHousehold(fd);
  if (!house.data) return { error: house.error!, step: 2 };
  return { data: { house: house.data, self: self.data, files, faceVec: readFaceVec(fd) } };
}

/** Saves the house + the person as its first member + their photos. Runs with full access, AFTER the checks above. */
export async function saveRegistrationDetails(userId: string, mobile: string, d: RegistrationDetails):
  Promise<{ ok: true } | { error: string }> {
  const admin = createAdminClient();
  const { data: existing } = await admin.from("households").select("id").eq("owner_id", userId).maybeSingle();
  if (existing) return { error: "Your house details are already saved." };

  const { data: house, error: hErr } = await admin.from("households").insert({ ...d.house, owner_id: userId }).select("id").single();
  if (hErr || !house) {
    if (hErr?.code === "23505" && hErr.message.includes("house_number"))
      return { error: `House number ${d.house.house_number} is already registered. Please check it, or leave it empty.` };
    return { error: "Could not save your house details. Please try again." };
  }
  const { data: me, error: mErr } = await admin.from("members")
    .insert({ ...d.self, mobile, household_id: house.id }).select("*").single<Member>();
  if (mErr || !me) {
    await admin.from("households").delete().eq("id", house.id);
    return { error: mobileTakenMessage(mErr) ?? nameTakenMessage(mErr) ?? "Could not save your details. Please try again." };
  }
  const up = await savePeopleFiles(me, d.files);
  if ("error" in up) return { error: up.error ?? "Could not save your photo." };
  if (d.files.photo) await saveFacePrint(me.id, d.faceVec);
  return { ok: true };
}
