import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * A person can exist twice: as a login account (profile) and as a family member in a house.
 * They are the same person when the mobile number is the same. Whenever the name changes in
 * one place, this keeps the other in step, so the new name shows everywhere.
 */

/** Family member renamed -> rename that person's login account too (never the Dev/owner account) */
export async function syncProfileName(mobile: string | null | undefined, fullName: string) {
  if (!mobile) return;
  const admin = createAdminClient();
  const { data: p } = await admin.from("profiles").select("id, full_name").eq("mobile", mobile).maybeSingle();
  if (!p || p.full_name === fullName) return;
  const { data: state } = await admin.rpc("sys_owner_state", { p_owner: p.id });
  if ((state as { is_owner?: boolean } | null)?.is_owner) return;
  await admin.from("profiles").update({ full_name: fullName }).eq("id", p.id);
}

/** Login account renamed -> rename the matching family member (in any house). Returns false if the name is taken. */
export async function syncMemberNames(mobile: string | null | undefined, name: { full_name: string; first_name: string; last_name: string }) {
  if (!mobile) return true;
  const { error } = await createAdminClient().from("members").update(name).eq("mobile", mobile);
  return !error;
}
