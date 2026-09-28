import "server-only";
import webpush from "web-push";
import { createAdminClient } from "./supabase/admin";

export type PushMessage = { title: string; body: string; url: string; tag?: string };

let ready: boolean | null = null;
function setup() {
  if (ready !== null) return ready;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return (ready = false);
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:admin@pazhanjanacare.in", pub, priv);
  return (ready = true);
}

type Target = { everyone: true } | { admins: true } | { userIds: string[] };

/**
 * Sends an app notification to approved, active people who turned notifications on.
 * Never throws: a failed notification must not break the action that triggered it.
 */
export async function sendPush(target: Target, msg: PushMessage) {
  try {
    if (!setup()) return;
    const admin = createAdminClient();
    let q = admin
      .from("push_subscriptions")
      .select("id, endpoint, p256dh, auth, profiles!inner(status, is_active, role)")
      .eq("profiles.status", "approved")
      .eq("profiles.is_active", true);
    if ("admins" in target) q = q.eq("profiles.role", "admin");
    if ("userIds" in target) {
      if (target.userIds.length === 0) return;
      q = q.in("user_id", target.userIds);
    }
    const { data } = await q;
    const payload = JSON.stringify({
      title: msg.title.slice(0, 80),
      body: msg.body.slice(0, 180),
      url: msg.url,
      tag: msg.tag,
    });
    await Promise.allSettled(
      (data ?? []).map(async (s) => {
        try {
          await webpush.sendNotification(
            { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
            payload,
            { TTL: 60 * 60 * 24 },
          );
        } catch (e) {
          const code = (e as { statusCode?: number }).statusCode;
          if (code === 404 || code === 410) await admin.from("push_subscriptions").delete().eq("id", s.id);
        }
      }),
    );
  } catch (e) {
    console.error("[push]", e);
  }
}
