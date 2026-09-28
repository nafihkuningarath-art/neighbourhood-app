"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { requireAdmin, requireMember } from "@/lib/auth";
import { sendPush } from "@/lib/push";
import { fail, optionalText, readDateParts, readTime, text, UUID_RE } from "@/lib/validate";
import {
  COMPLAINT_CATEGORIES, COMPLAINT_STATUSES, CONTACT_CATEGORIES, STATUS_LABEL,
  type ComplaintStatus, type FormState,
} from "@/lib/types";

function uuid(fd: FormData, key: string) {
  const v = String(fd.get(key) ?? "");
  return UUID_RE.test(v) ? v : null;
}

function refreshCommunity() {
  revalidatePath("/home", "layout");
  revalidatePath("/admin", "layout");
}

/* ---------------------------- Announcements ---------------------------- */

export async function postAnnouncement(_: FormState, fd: FormData): Promise<FormState> {
  const { supabase } = await requireAdmin();
  const title = text(fd, "title", 120);
  const body = String(fd.get("body") ?? "").trim().slice(0, 2000);
  const is_pinned = fd.get("is_pinned") === "on";
  const notify = fd.get("notify") === "on";
  if (title.length < 3) return fail(fd, "Please write a title (at least 3 letters).");
  if (!body) return fail(fd, "Please write the message.");

  const { error } = await supabase.from("announcements").insert({ title, body, is_pinned });
  if (error) return fail(fd, "Could not post. Please try again.");
  if (notify) after(() => sendPush({ everyone: true }, { title: `📢 ${title}`, body, url: "/home/news", tag: "news" }));
  refreshCommunity();
  redirect("/admin/community/announcements");
}

export async function deleteAnnouncement(_: FormState, fd: FormData): Promise<FormState> {
  const { supabase } = await requireAdmin();
  const id = uuid(fd, "id");
  if (!id) return fail(fd, "Not found.");
  const { error } = await supabase.from("announcements").delete().eq("id", id);
  if (error) return fail(fd, "Could not delete.");
  refreshCommunity();
  return { ok: "Deleted" };
}

/* -------------------------------- Events ------------------------------- */

export async function saveEvent(_: FormState, fd: FormData): Promise<FormState> {
  const { supabase } = await requireAdmin();
  const title = text(fd, "title", 120);
  const description = String(fd.get("description") ?? "").trim().slice(0, 2000) || null;
  const location = optionalText(fd, "location", 150);
  const date = readDateParts(fd, "ev");
  const time = readTime(fd, "ev_time");
  const notify = fd.get("notify") === "on";
  if (title.length < 3) return fail(fd, "Please write the event name.");
  if (!date) return fail(fd, "Please choose a correct date (day, month and year).");
  if (!time) return fail(fd, "Please choose the time.");
  const starts_at = `${date}T${time}:00+05:30`; // India time
  if (new Date(starts_at).getTime() < Date.now() - 60 * 60 * 1000) return fail(fd, "That date and time has already passed.");

  const { error } = await supabase.from("events").insert({ title, description, location, starts_at });
  if (error) return fail(fd, "Could not save the event. Please try again.");
  if (notify)
    after(() => sendPush({ everyone: true }, {
      title: `📅 ${title}`,
      body: `${date.split("-").reverse().join("/")} · tap to say if your family is coming`,
      url: "/home/news",
      tag: "event",
    }));
  refreshCommunity();
  redirect("/admin/community/events");
}

export async function deleteEvent(_: FormState, fd: FormData): Promise<FormState> {
  const { supabase } = await requireAdmin();
  const id = uuid(fd, "id");
  if (!id) return fail(fd, "Not found.");
  const { error } = await supabase.from("events").delete().eq("id", id);
  if (error) return fail(fd, "Could not delete.");
  refreshCommunity();
  return { ok: "Deleted" };
}

/** A family says whether they are coming, and how many people */
export async function rsvpEvent(_: FormState, fd: FormData): Promise<FormState> {
  const { supabase, user } = await requireMember();
  const event_id = uuid(fd, "event_id");
  if (!event_id) return fail(fd, "Event not found.");
  const going = fd.get("going") === "yes";
  const people = Math.min(50, Math.max(1, Number.parseInt(String(fd.get("people") ?? "1"), 10) || 1));
  const { data: house } = await supabase.from("households").select("id").eq("owner_id", user.id).maybeSingle();
  if (!house) return fail(fd, "Please add your house details first.");
  const { error } = await supabase
    .from("event_rsvps")
    .upsert({ event_id, household_id: house.id, going, people }, { onConflict: "event_id,household_id" });
  if (error) return fail(fd, "Could not save your answer. Please try again.");
  revalidatePath("/home/news");
  return { ok: going ? `Great! Saved: ${people} ${people === 1 ? "person" : "people"} coming.` : "Saved: not coming." };
}

/* -------------------------- Emergency contacts -------------------------- */

export async function saveContact(_: FormState, fd: FormData): Promise<FormState> {
  const { supabase } = await requireAdmin();
  const name = text(fd, "name", 80);
  const category = text(fd, "category", 20);
  const phone = text(fd, "phone", 20);
  const notes = optionalText(fd, "notes", 150);
  const sort_order = Number.parseInt(String(fd.get("sort_order") ?? "0"), 10) || 0;
  if (name.length < 2) return fail(fd, "Please enter a name.");
  if (!(CONTACT_CATEGORIES as readonly string[]).includes(category)) return fail(fd, "Please choose a type.");
  if (!/^\+?[0-9 ]{3,20}$/.test(phone)) return fail(fd, "Please enter a correct phone number (digits only, e.g. 108 or +91 94470 12345).");
  const { error } = await supabase.from("emergency_contacts").insert({ name, category, phone, notes, sort_order });
  if (error) return fail(fd, "Could not save. Please try again.");
  refreshCommunity();
  redirect("/admin/community/contacts");
}

export async function deleteContact(_: FormState, fd: FormData): Promise<FormState> {
  const { supabase } = await requireAdmin();
  const id = uuid(fd, "id");
  if (!id) return fail(fd, "Not found.");
  const { error } = await supabase.from("emergency_contacts").delete().eq("id", id);
  if (error) return fail(fd, "Could not delete.");
  refreshCommunity();
  return { ok: "Deleted" };
}

/* ------------------------ Complaints & requests ------------------------ */

export async function createComplaint(_: FormState, fd: FormData): Promise<FormState> {
  const { supabase, user, profile } = await requireMember();
  const category = text(fd, "category", 20);
  const title = text(fd, "title", 120);
  const description = String(fd.get("description") ?? "").trim().slice(0, 1000) || null;
  if (!(COMPLAINT_CATEGORIES as readonly string[]).includes(category)) return fail(fd, "Please choose a type.");
  if (title.length < 3) return fail(fd, "Please say in a few words what the problem is.");
  const { data: house } = await supabase.from("households").select("id, house_name").eq("owner_id", user.id).maybeSingle();
  if (!house) return fail(fd, "Please add your house details first.");
  const { error } = await supabase.from("complaints").insert({ household_id: house.id, category, title, description });
  if (error) return fail(fd, "Could not send. Please try again.");
  after(() => sendPush({ admins: true }, {
    title: `🛠 New request: ${category}`,
    body: `${title} — ${profile.full_name}, ${house.house_name}`,
    url: "/admin/community/complaints",
    tag: "complaint",
  }));
  refreshCommunity();
  redirect("/home/help?sent=1");
}

export async function updateComplaint(_: FormState, fd: FormData): Promise<FormState> {
  const { supabase } = await requireAdmin();
  const id = uuid(fd, "id");
  const status = text(fd, "status", 20) as ComplaintStatus;
  const admin_note = optionalText(fd, "admin_note", 500);
  if (!id) return fail(fd, "Not found.");
  if (!(COMPLAINT_STATUSES as readonly string[]).includes(status)) return fail(fd, "Please choose a status.");
  const { data, error } = await supabase
    .from("complaints").update({ status, admin_note }).eq("id", id)
    .select("title, households(owner_id)").maybeSingle<{ title: string; households: { owner_id: string } | null }>();
  if (error || !data) return fail(fd, "Could not save. Please try again.");
  const owner = data.households?.owner_id;
  if (owner)
    after(() => sendPush({ userIds: [owner] }, {
      title: `Your request: ${STATUS_LABEL[status]}`,
      body: admin_note ? `${data.title} — ${admin_note}` : data.title,
      url: "/home/help",
      tag: `complaint-${id}`,
    }));
  refreshCommunity();
  return { ok: `Saved as "${STATUS_LABEL[status]}". The family has been notified.` };
}
