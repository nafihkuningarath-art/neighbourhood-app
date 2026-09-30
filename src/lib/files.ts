import "server-only";
import { createAdminClient } from "./supabase/admin";
import { MAX_POST_FILES, type Announcement, type PostFile } from "./types";

/**
 * Photos and PDFs on posts live in a PRIVATE storage bucket.
 * Nobody can open them directly: the server (after checking the person is an
 * approved member) makes a link that stops working after 1 hour.
 */
export const BUCKET = "news-files";
const LINK_SECONDS = 60 * 60;

export const FILE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf",
};
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const PATH_RE = new RegExp(`^(${UUID})/${UUID}\\.(jpg|png|webp|pdf)$`);

/** Checks the list of files sent by the admin's form. Returns null if anything is wrong. */
export function readPostFiles(raw: string, folder: string): PostFile[] | null {
  if (!raw) return [];
  let list: unknown;
  try { list = JSON.parse(raw); } catch { return null; }
  if (!Array.isArray(list) || list.length > MAX_POST_FILES) return null;
  const out: PostFile[] = [];
  for (const f of list) {
    if (!f || typeof f !== "object") return null;
    const { path, type, name } = f as Record<string, unknown>;
    if (typeof path !== "string" || typeof type !== "string" || typeof name !== "string") return null;
    const m = path.match(PATH_RE);
    if (!m || m[1] !== folder || FILE_TYPES[type] !== m[2]) return null;
    const clean = name.replace(/[^\p{L}\p{N} ._()-]/gu, "").trim().slice(0, 120) || "file";
    out.push({ path, type, name: clean });
  }
  return out;
}

/** True if every file really was uploaded (so a post never shows a broken file) */
export async function filesExist(folder: string, files: PostFile[]) {
  if (!files.length) return true;
  const { data } = await createAdminClient().storage.from(BUCKET).list(folder, { limit: 20 });
  const names = new Set((data ?? []).map((o) => `${folder}/${o.name}`));
  return files.every((f) => names.has(f.path));
}

/** Short-lived links for the files on these posts. Call ONLY after checking the viewer is allowed. */
export async function fileLinks(posts: Pick<Announcement, "files">[]): Promise<Record<string, string>> {
  const paths = [...new Set(posts.flatMap((p) => (p.files ?? []).map((f) => f.path)))];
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

/** Removes a post's files (when the post is deleted, or the upload was cancelled) */
export async function removeFolder(folder: string) {
  try {
    const storage = createAdminClient().storage.from(BUCKET);
    const { data } = await storage.list(folder, { limit: 20 });
    if (data?.length) await storage.remove(data.map((o) => `${folder}/${o.name}`));
  } catch {
    /* never block the delete because of storage */
  }
}
