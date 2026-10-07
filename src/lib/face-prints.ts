import "server-only";
import { createAdminClient } from "./supabase/admin";
import { photoLinks } from "./people-files";

/**
 * Private "face prints" (128 numbers made on the phone, NOT photos) used only to WARN the committee
 * when two members may be the same person. Nothing is blocked by this. Only the server can read them.
 */

/** Reads the face print from a form; null if missing or not valid (the photo still works without it) */
export function readFaceVec(fd: FormData): number[] | null {
  const raw = fd.get("face_vec");
  if (typeof raw !== "string" || raw.length < 10 || raw.length > 6000) return null;
  try {
    const v: unknown = JSON.parse(raw);
    if (!Array.isArray(v) || v.length !== 128) return null;
    if (!v.every((n) => typeof n === "number" && Number.isFinite(n) && Math.abs(n) < 10)) return null;
    return v as number[];
  } catch {
    return null;
  }
}

export async function saveFacePrint(memberId: string, vec: number[] | null) {
  if (!vec) return;
  try {
    await createAdminClient().rpc("sys_set_face_print", { p_member: memberId, p_vec: vec });
  } catch { /* a missing warning must never stop a registration */ }
}

export type FaceTwin = {
  key: string;
  mine: { name: string; photo?: string };
  other: { name: string; house: string; photo?: string };
};

/** Pairs "member of this house" <-> "very similar member elsewhere". Call only for admins. */
export async function faceTwinsFor(householdId: string): Promise<FaceTwin[]> {
  try {
    const admin = createAdminClient();
    const { data } = await admin.rpc("sys_face_twins", { p_household: householdId });
    const rows = (data ?? []) as { member_id: string; other_id: string }[];
    if (!rows.length) return [];
    const ids = [...new Set(rows.flatMap((r) => [r.member_id, r.other_id]))];
    const { data: ms } = await admin.from("members").select("id, full_name, photo_path, household_id, households(house_name)").in("id", ids);
    type M = { id: string; full_name: string; photo_path: string | null; household_id: string; households: { house_name: string } | { house_name: string }[] | null };
    const by = new Map(((ms ?? []) as unknown as M[]).map((m) => [m.id, m]));
    const links = await photoLinks((ms ?? []) as { photo_path: string | null }[]);
    const houseName = (m: M) => (Array.isArray(m.households) ? m.households[0]?.house_name : m.households?.house_name) ?? "another house";
    return rows.flatMap((r) => {
      const a = by.get(r.member_id), b = by.get(r.other_id);
      if (!a || !b) return [];
      return [{
        key: `${a.id}-${b.id}`,
        mine: { name: a.full_name, photo: a.photo_path ? links[a.photo_path] : undefined },
        other: { name: b.full_name, house: b.household_id === a.household_id ? "this same family" : houseName(b), photo: b.photo_path ? links[b.photo_path] : undefined },
      }];
    });
  } catch {
    return [];
  }
}
