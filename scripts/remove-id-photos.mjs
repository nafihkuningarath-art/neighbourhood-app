// One-time clean-up: deletes every ID document photo (Aadhaar / passport / licence)
// from Supabase storage, and clears the ID details from the members table.
// Run from the project folder:  node --env-file=.env.local scripts/remove-id-photos.mjs
// Uses NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY from .env.local (never printed).
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SECRET_KEY in .env.local");
  process.exit(1);
}
const db = createClient(url, key, { auth: { persistSession: false } });

const { data: rows, error } = await db.from("members").select("id, id_path").not("id_path", "is", null);
if (error) {
  if (/id_path/.test(error.message)) { console.log("ID columns are already gone — nothing to clean."); process.exit(0); }
  console.error("Could not read members:", error.message);
  process.exit(1);
}
const paths = rows.map((r) => r.id_path);
console.log(`Found ${paths.length} ID photo(s) to delete.`);

let deleted = 0;
for (let i = 0; i < paths.length; i += 100) {
  const chunk = paths.slice(i, i + 100);
  const { data, error: rmErr } = await db.storage.from("people-files").remove(chunk);
  if (rmErr) { console.error("Storage delete failed:", rmErr.message); process.exit(1); }
  deleted += data?.length ?? 0;
}
console.log(`Deleted ${deleted} file(s) from storage.`);

const { error: upErr, count } = await db.from("members")
  .update({ id_type: null, id_last4: null, id_path: null, face_check: null, face_score: null }, { count: "exact" })
  .or("id_type.not.is.null,id_path.not.is.null,face_check.not.is.null");
if (upErr) { console.error("Could not clear ID details:", upErr.message); process.exit(1); }
console.log(`Cleared ID details for ${count ?? 0} member(s). Done.`);
