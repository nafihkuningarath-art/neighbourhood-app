import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { TickerItem } from "@/components/NewsTicker";
import { fileLinks } from "./files";
import { hoursAgo, showDate, showEventTime } from "./format";
import { POST_KIND_LABEL, type Announcement, type BloodRequest, type EventItem } from "./types";

const MAX_ITEMS = 8;
const DAYS = 30;

/** Today's date in India, as YYYY-MM-DD */
function todayIST() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}

/** Posts from the last 30 days that are still meant to be on the bar */
async function recentPosts(supabase: SupabaseClient) {
  const { data } = await supabase.from("announcements").select("*")
    .gte("created_at", hoursAgo(24 * DAYS))
    .or(`show_until.is.null,show_until.gte.${todayIST()}`)
    .order("is_pinned", { ascending: false }).order("created_at", { ascending: false })
    .limit(20).returns<Announcement[]>();
  return data ?? [];
}

async function nextEvents(supabase: SupabaseClient) {
  const { data } = await supabase.from("events").select("*")
    .gte("starts_at", hoursAgo(2)).lte("starts_at", new Date(Date.now() + DAYS * 864e5).toISOString())
    .order("starts_at").limit(3).returns<EventItem[]>();
  return data ?? [];
}

/** Posts in bar order: blood needed, urgent, pinned, then newest. Photo = first image, if any. */
async function postItems(posts: Announcement[], href: (p: Announcement) => string): Promise<TickerItem[]> {
  const rank = (p: Announcement) => (p.kind === "blood" ? 0 : p.kind === "urgent" ? 1 : p.is_pinned ? 2 : 3);
  const sorted = [...posts].sort((a, b) => rank(a) - rank(b) || b.created_at.localeCompare(a.created_at));
  const firstImages = sorted.map((p) => ({ files: (p.files ?? []).filter((f) => f.type.startsWith("image/")).slice(0, 1) }));
  const links = await fileLinks(firstImages);
  return sorted.map((p, i) => ({
    id: `post-${p.id}`,
    kind: p.kind ?? "news",
    label: `${POST_KIND_LABEL[p.kind ?? "news"]} · ${showDate(p.created_at)}`,
    title: p.title,
    meta: p.body.replace(/\s+/g, " ").slice(0, 120),
    href: href(p),
    image: firstImages[i].files[0] ? links[firstImages[i].files[0].path] : undefined,
    pinned: p.is_pinned,
    files: (p.files ?? []).length || undefined,
  }));
}

function eventItems(events: EventItem[], href: string): TickerItem[] {
  return events.map((e) => ({
    id: `event-${e.id}`,
    kind: "event" as const,
    label: "Event",
    title: e.title,
    meta: `${showEventTime(e.starts_at)}${e.location ? ` · ${e.location}` : ""}`,
    href,
  }));
}

/** Residents: blood needed, urgent news, announcements, upcoming events */
export async function residentTicker(supabase: SupabaseClient): Promise<TickerItem[]> {
  const [posts, events] = await Promise.all([recentPosts(supabase), nextEvents(supabase)]);
  const items = await postItems(posts, (p) => `/home/news#post-${p.id}`);
  const important = items.filter((i) => i.kind === "blood" || i.kind === "urgent" || i.pinned);
  const rest = items.filter((i) => !important.includes(i));
  return [...important, ...eventItems(events, "/home/news"), ...rest].slice(0, MAX_ITEMS);
}

type ComplaintRow = { id: string; category: string; title: string; status: string; created_at: string; households: { house_name: string } | null };

/** Admins: blood requests to check, open complaints, then news and events */
export async function adminTicker(supabase: SupabaseClient): Promise<TickerItem[]> {
  const [{ data: blood }, { data: complaints }, posts, events] = await Promise.all([
    supabase.from("blood_requests").select("*").eq("status", "pending")
      .order("created_at", { ascending: false }).limit(3).returns<BloodRequest[]>(),
    supabase.from("complaints").select("id, category, title, status, created_at, households(house_name)")
      .neq("status", "resolved").gte("created_at", hoursAgo(24 * DAYS))
      .order("created_at", { ascending: false }).limit(3).returns<ComplaintRow[]>(),
    recentPosts(supabase),
    nextEvents(supabase),
  ]);

  const bloodItems: TickerItem[] = (blood ?? []).map((b) => ({
    id: `blood-${b.id}`,
    kind: "blood-request",
    label: `Blood request · check & share`,
    title: `${b.blood_group} blood needed for ${b.patient_name}`,
    meta: `${b.hospital} · needed ${showDate(b.needed_on)}`,
    href: "/admin/community/blood",
  }));
  const complaintItems: TickerItem[] = (complaints ?? []).map((c) => ({
    id: `complaint-${c.id}`,
    kind: "complaint",
    label: `Complaint · ${c.category} · ${c.status === "open" ? "Open" : "In progress"}`,
    title: c.title,
    meta: `${c.households?.house_name ?? "A family"} · ${showDate(c.created_at)}`,
    href: "/admin/community/complaints",
  }));
  const newsItems = await postItems(posts, () => "/admin/community/announcements");
  const important = newsItems.filter((i) => i.kind === "blood" || i.kind === "urgent" || i.pinned);
  const rest = newsItems.filter((i) => !important.includes(i));

  return [...bloodItems, ...complaintItems, ...important, ...eventItems(events, "/admin/community/events"), ...rest]
    .slice(0, MAX_ITEMS);
}
