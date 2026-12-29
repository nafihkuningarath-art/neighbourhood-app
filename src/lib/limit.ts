import "server-only";
import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { createAdminClient } from "./supabase/admin";

const short = (v: string) => createHash("sha256").update(v).digest("hex").slice(0, 24);

/** Counts one try. false = this key had too many tries. (Uses the same private counter table as Sahai, with its own keys.) */
export async function underLimit(kind: string, value: string, max: number, minutes = 60) {
  const { data } = await createAdminClient().rpc("sys_sahai_allow", { p_key: `${kind}:${short(value)}`, p_max: max, p_mins: minutes });
  return data !== false;
}

/** The person's internet connection (never stored as it is, only scrambled) */
export async function callerIp() {
  return ((await headers()).get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
}
