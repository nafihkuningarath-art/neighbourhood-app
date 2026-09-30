import "server-only";
import { createAdminClient } from "./supabase/admin";

/** until = null means no end date: works until the owner turns it off */
export type SharedCode = { code: string; until: string | null; uses: number };

/** The shared registration code, only while the owner has it switched on. Call only after checking the viewer is an admin/owner. */
export async function getSharedCode(): Promise<SharedCode | null> {
  const { data } = await createAdminClient().rpc("sys_shared_code_get");
  const d = data as SharedCode | null;
  return d?.code ? d : null;
}
