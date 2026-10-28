import { createHash } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { getMe, isApproved } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { buildSystemPrompt } from "@/lib/sahai/knowledge";
import { streamReply, type ChatMsg } from "@/lib/sahai/provider";
import { faqAnswer } from "@/lib/sahai/faq";
import type { SahaiMode } from "@/lib/sahai/links";

export const maxDuration = 60;

const MAX_HISTORY = 12;
const MAX_CHARS = 600;
const LIMIT: Record<SahaiMode, number> = { admin: 80, resident: 60, waiting: 40, public: 20 }; // questions per hour

function json(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

/** Sahai: answers questions about how to use the app. It never reads the database. */
export async function POST(req: NextRequest) {
  // Only accept calls from our own site
  const origin = req.headers.get("origin");
  if (!origin || new URL(origin).host !== req.nextUrl.host) return json("forbidden", 403);
  if (Number(req.headers.get("content-length") ?? 0) > 20000) return json("too_big", 413);

  // Who is asking is decided here, never trusted from the browser
  const { user, profile, open } = await getMe();
  let mode: SahaiMode = "public";
  if (user && open && profile) mode = isApproved(profile) ? (profile.role === "admin" ? "admin" : "resident") : "waiting";

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return json("bad_request", 400);
  }
  const list = (raw as { messages?: unknown })?.messages;
  if (!Array.isArray(list)) return json("bad_request", 400);
  const messages: ChatMsg[] = [];
  for (const m of list.slice(-MAX_HISTORY)) {
    const r = (m as { role?: unknown })?.role;
    const c = (m as { content?: unknown })?.content;
    if ((r !== "user" && r !== "assistant") || typeof c !== "string") continue;
    const text = c.slice(0, MAX_CHARS).trim();
    if (text) messages.push({ role: r, content: text });
  }
  while (messages.length && messages[0].role !== "user") messages.shift();
  if (!messages.length || messages[messages.length - 1].role !== "user") return json("bad_request", 400);

  // Hourly limit per person (per phone for guests). If the check itself fails we say no, so costs can never run away.
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
  const key = user ? `u:${user.id}` : `ip:${createHash("sha256").update(ip).digest("hex").slice(0, 24)}`;
  const { data: allowed, error } = await createAdminClient().rpc("sys_sahai_allow", { p_key: key, p_max: LIMIT[mode], p_mins: 60 });
  if (error) return json("not_ready", 503);
  if (allowed !== true) return json("slow_down", 429);

  const system = buildSystemPrompt(mode);
  const enc = new TextEncoder();
  const question = messages[messages.length - 1].content;
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let sent = false;
      try {
        for await (const t of streamReply(system, messages, req.signal)) {
          sent = true;
          controller.enqueue(enc.encode(t));
        }
        if (!sent) throw new Error("empty answer");
      } catch (e) {
        console.error("sahai provider failed:", e instanceof Error ? e.message : "unknown");
        // No AI could answer: give the built-in answer so the person is never left with an error
        controller.enqueue(enc.encode(sent ? "\n\n[[error]]" : faqAnswer(question, mode)));
      } finally {
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      }
    },
  });
  return new Response(stream, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" },
  });
}
