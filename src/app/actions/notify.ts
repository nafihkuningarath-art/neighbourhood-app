"use server";

import { redirect } from "next/navigation";
import { getMe } from "@/lib/auth";

async function signedIn() {
  const me = await getMe();
  if (!me.user) redirect("/login");
  return me;
}

type Sub = { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };

/** Remember this phone so we can send it app notifications */
export async function savePushSubscription(sub: Sub) {
  const { supabase } = await signedIn();
  const endpoint = typeof sub?.endpoint === "string" ? sub.endpoint : "";
  const p256dh = typeof sub?.keys?.p256dh === "string" ? sub.keys.p256dh : "";
  const auth = typeof sub?.keys?.auth === "string" ? sub.keys.auth : "";
  if (!endpoint.startsWith("https://") || endpoint.length > 1900 || !p256dh || p256dh.length > 190 || !auth || auth.length > 90)
    return { ok: false };
  const { error } = await supabase.rpc("save_push_subscription", { p_endpoint: endpoint, p_p256dh: p256dh, p_auth: auth });
  return { ok: !error };
}

export async function deletePushSubscription(endpoint: string) {
  const { supabase } = await signedIn();
  if (typeof endpoint !== "string" || !endpoint) return { ok: false };
  const { error } = await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint);
  return { ok: !error };
}
