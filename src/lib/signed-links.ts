import "server-only";
import { unstable_cache } from "next/cache";
import { createAdminClient } from "./supabase/admin";

/**
 * Short-lived links for private photos / files (they stop working after 1 hour).
 * The same link is given again for up to 30 minutes, so the phone can keep the photo instead of
 * downloading it again on every page. Call ONLY after checking the viewer is allowed to see these files.
 */
const LINK_SECONDS = 60 * 60;
const REUSE_SECONDS = 30 * 60;
type Links = { until: number; links: Record<string, string> };

async function makeLinks(bucket: string, paths: string[]): Promise<Links> {
  const until = Date.now() + LINK_SECONDS * 1000;
  const { data, error } = await createAdminClient().storage.from(bucket).createSignedUrls(paths, LINK_SECONDS);
  if (error) throw error; // a failure is never remembered
  const links: Record<string, string> = {};
  for (const d of data ?? []) if (d.path && d.signedUrl && !d.error) links[d.path] = d.signedUrl;
  if (Object.keys(links).length === 0) throw new Error("no links");
  return { until, links };
}

const rememberedLinks = unstable_cache(makeLinks, ["signed-links"], { revalidate: REUSE_SECONDS });

export async function signedLinks(bucket: string, list: (string | null | undefined)[]): Promise<Record<string, string>> {
  const paths = [...new Set(list.filter((p): p is string => !!p))].sort();
  if (!paths.length) return {};
  try {
    const kept = await rememberedLinks(bucket, paths);
    // never hand out a link that is about to stop working
    if (kept.until - Date.now() > 10 * 60 * 1000) return kept.links;
    return (await makeLinks(bucket, paths)).links;
  } catch {
    return {};
  }
}
