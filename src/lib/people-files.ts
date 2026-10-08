import "server-only";
import { createAdminClient } from "./supabase/admin";
import type { Member } from "./types";

/**
 * People's face photos live in a PRIVATE storage bucket.
 * Only the server can read or write it. Pages get links that stop working after 1 hour,
 * and only after checking the viewer is allowed (own family, or an admin).
 * No ID documents (Aadhaar / passport / licence) are collected or stored.
 */
const BUCKET = "people-files";
const MAX_BYTES = 3 * 1024 * 1024;
const LINK_SECONDS = 60 * 60;

/** A real JPEG starts with FF D8 FF (the phone makes every photo a JPEG before sending) */
async function readJpeg(v: FormDataEntryValue | null): Promise<Uint8Array | null | false> {
  if (!v || typeof v === "string" || v.size === 0) return null;
  if (v.size > MAX_BYTES) return false;
  const bytes = new Uint8Array(await v.arrayBuffer());
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) return false;
  return bytes;
}

export type PeopleFiles = { photo: Uint8Array | null };

/** Reads "photo_file" from a form. Returns an error message if it is not a proper photo. */
export async function readPeopleFiles(fd: FormData): Promise<PeopleFiles | { error: string }> {
  const photo = await readJpeg(fd.get("photo_file"));
  if (photo === false) return { error: "That photo could not be used. Please take it again." };
  return { photo };
}

/**
 * Saves the face photo for a member (call ONLY after checking the member belongs to the
 * person's own house, or the person is an admin). The old photo is removed.
 */
export async function savePeopleFiles(member: Pick<Member, "id" | "household_id" | "photo_path">, files: PeopleFiles) {
  if (!files.photo) return { ok: true };
  const admin = createAdminClient();
  const storage = admin.storage.from(BUCKET);
  const path = `${member.household_id}/${crypto.randomUUID()}.jpg`;
  const { error: upErr } = await storage.upload(path, files.photo, { contentType: "image/jpeg", upsert: false });
  if (upErr) return { error: "Could not save the photo. Please try again." };
  const { error } = await admin.from("members").update({ photo_path: path }).eq("id", member.id).eq("household_id", member.household_id);
  if (error) { await storage.remove([path]).catch(() => null); return { error: "Could not save the photo. Please try again." }; }
  if (member.photo_path) await storage.remove([member.photo_path]).catch(() => null);
  return { ok: true };
}

/** Short-lived links to members' face photos. Call only after checking the viewer may see these members. */
export async function photoLinks(members: Pick<Member, "photo_path">[]): Promise<Record<string, string>> {
  return signPaths(members.map((m) => m.photo_path));
}

async function signPaths(list: (string | null)[]): Promise<Record<string, string>> {
  const paths = [...new Set(list.filter((p): p is string => !!p))];
  if (!paths.length) return {};
  try {
    const { data } = await createAdminClient().storage.from(BUCKET).createSignedUrls(paths, LINK_SECONDS);
    const out: Record<string, string> = {};
    for (const d of data ?? []) if (d.path && d.signedUrl && !d.error) out[d.path] = d.signedUrl;
    return out;
  } catch {
    return {};
  }
}

/** Removes one photo file from storage (a failure here never blocks the caller) */
export async function removePhotoFile(path: string) {
  try { await createAdminClient().storage.from(BUCKET).remove([path]); } catch { /* ignore */ }
}

/** Removes a family's photo files (when a house is deleted) */
export async function removeHouseFiles(householdId: string) {
  try {
    const storage = createAdminClient().storage.from(BUCKET);
    const { data } = await storage.list(householdId, { limit: 200 });
    if (data?.length) await storage.remove(data.map((o) => `${householdId}/${o.name}`));
  } catch {
    /* never block a delete because of storage */
  }
}

/** What's still missing for a person: a face photo and the date of birth */
export function missingFor(m: Pick<Member, "photo_path" | "date_of_birth">) {
  return { photo: !m.photo_path, dob: !m.date_of_birth };
}

/** true = 18+, false = child, null = date of birth unknown */
export function isAdult(dob: string | null) {
  if (!dob) return null;
  const [y, mo, d] = dob.split("-").map(Number);
  const now = new Date();
  let age = now.getFullYear() - y;
  if (now.getMonth() + 1 < mo || (now.getMonth() + 1 === mo && now.getDate() < d)) age--;
  return age >= 18;
}

/** Work cities already typed by anyone (just the city names, as suggestions so spelling stays the same) */
export async function knownCities(): Promise<string[]> {
  const { data } = await createAdminClient().from("members").select("work_city").not("work_city", "is", null).limit(2000);
  return [...new Set((data ?? []).map((r) => r.work_city as string))].sort().slice(0, 300);
}
