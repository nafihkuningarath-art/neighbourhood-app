import "server-only";
import { createAdminClient } from "./supabase/admin";
import type { PostFile } from "./types";

/**
 * Photos / videos / PDFs on "Report a problem". PRIVATE storage: the family and admins
 * get links that stop working after 1 hour. Files go in "<house id>/<random folder>/".
 */
export const COMPLAINT_BUCKET = "complaint-files";
export const COMPLAINT_TYPES: Record<string, string> = {
  "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf",
  "video/mp4": "mp4", "video/quicktime": "mov", "video/webm": "webm",
};
export const MAX_COMPLAINT_FILES = 3;
export const MAX_COMPLAINT_MB = 25;
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const LINK_SECONDS = 60 * 60;

/** Checks the file list sent by the form: right folder, allowed types, max 3. null = something's wrong. */
export function readComplaintFiles(raw: string, folder: string): PostFile[] | null {
  if (!raw) return [];
  let list: unknown;
  try { list = JSON.parse(raw); } catch { return null; }
  if (!Array.isArray(list) || list.length > MAX_COMPLAINT_FILES) return null;
  const re = new RegExp(`^${folder.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/${UUID}\\.(jpg|png|webp|pdf|mp4|mov|webm)$`);
  const out: PostFile[] = [];
  for (const f of list) {
    if (!f || typeof f !== "object") return null;
    const { path, type, name } = f as Record<string, unknown>;
    if (typeof path !== "string" || typeof type !== "string" || typeof name !== "string") return null;
    const m = path.match(re);
    if (!m || COMPLAINT_TYPES[type] !== m[1]) return null;
    out.push({ path, type, name: name.replace(/[^\p{L}\p{N} ._()-]/gu, "").trim().slice(0, 120) || "file" });
  }
  return out;
}

export async function complaintFilesExist(folder: string, files: PostFile[]) {
  if (!files.length) return true;
  const { data } = await createAdminClient().storage.from(COMPLAINT_BUCKET).list(folder, { limit: 20 });
  const names = new Set((data ?? []).map((o) => `${folder}/${o.name}`));
  return files.every((f) => names.has(f.path));
}

/** Links for files on these problems. Call ONLY after checking the viewer may see these problems. */
export async function complaintLinks(rows: { files?: PostFile[] | null }[]): Promise<Record<string, string>> {
  const paths = [...new Set(rows.flatMap((r) => (r.files ?? []).map((f) => f.path)))];
  if (!paths.length) return {};
  try {
    const { data } = await createAdminClient().storage.from(COMPLAINT_BUCKET).createSignedUrls(paths, LINK_SECONDS);
    const out: Record<string, string> = {};
    for (const d of data ?? []) if (d.path && d.signedUrl && !d.error) out[d.path] = d.signedUrl;
    return out;
  } catch {
    return {};
  }
}

export async function removeComplaintFolder(folder: string) {
  try {
    const storage = createAdminClient().storage.from(COMPLAINT_BUCKET);
    const { data } = await storage.list(folder, { limit: 20 });
    if (data?.length) await storage.remove(data.map((o) => `${folder}/${o.name}`));
  } catch {
    /* ignore */
  }
}
