"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { requireAdmin, requireMember } from "@/lib/auth";
import { sendPush } from "@/lib/push";
import { createAdminClient } from "@/lib/supabase/admin";
import { BUCKET, FILE_TYPES, filesExist, readPostFiles, removeFolder } from "@/lib/files";
import {
  COMPLAINT_BUCKET, COMPLAINT_TYPES, MAX_COMPLAINT_FILES, MAX_COMPLAINT_MB,
  complaintFilesExist, readComplaintFiles, removeComplaintFolder,
} from "@/lib/complaint-files";
import { fail, optionalText, readDateParts, readMobile, readTime, text, UUID_RE, MOBILE_ERROR } from "@/lib/validate";
import {
  BLOOD_GROUPS, COMPLAINT_CATEGORIES, COMPLAINT_STATUSES, CONTACT_CATEGORIES, MAX_FILE_MB, MAX_POST_FILES,
  POST_KINDS, STATUS_LABEL, type ComplaintStatus, type FormState, type PostKind,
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

/** Date N days from today in India, YYYY-MM-DD */
function daysFromToday(n: number) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(Date.now() + n * 864e5));
}

const KIND_EMOJI: Record<PostKind, string> = { news: "📰", announcement: "📢", urgent: "⚠️", blood: "🩸" };

/**
 * Step 1 of adding photos/PDFs: the admin's phone asks for one-time upload links.
 * Each link works for ONE file, for a short time, and only into a new folder.
 */
export async function prepareUpload(list: { type: string; size: number }[]):
  Promise<{ folder: string; slots: { path: string; url: string }[] } | { error: string }> {
  await requireAdmin();
  if (!Array.isArray(list) || list.length < 1 || list.length > MAX_POST_FILES)
    return { error: `You can add up to ${MAX_POST_FILES} photos or PDFs.` };
  const folder = crypto.randomUUID();
  const storage = createAdminClient().storage.from(BUCKET);
  const slots: { path: string; url: string }[] = [];
  for (const f of list) {
    const ext = FILE_TYPES[String(f?.type)];
    if (!ext) return { error: "Only photos (JPG, PNG, WEBP) and PDF files can be added." };
    if (!(Number(f.size) > 0) || Number(f.size) > MAX_FILE_MB * 1024 * 1024)
      return { error: `Each file must be smaller than ${MAX_FILE_MB} MB.` };
    const path = `${folder}/${crypto.randomUUID()}.${ext}`;
    const { data, error } = await storage.createSignedUploadUrl(path);
    if (error || !data) return { error: "Could not get ready to upload. Please try again." };
    slots.push({ path, url: data.signedUrl });
  }
  return { folder, slots };
}

export async function postAnnouncement(_: FormState, fd: FormData): Promise<FormState> {
  const { supabase } = await requireAdmin();
  const title = text(fd, "title", 120);
  const body = String(fd.get("body") ?? "").trim().slice(0, 2000);
  const kind = text(fd, "kind", 20) as PostKind;
  const is_pinned = fd.get("is_pinned") === "on";
  const notify = fd.get("notify") === "on";
  const folder = String(fd.get("folder") ?? "");
  const hasFiles = UUID_RE.test(folder);
  const files = hasFiles ? readPostFiles(String(fd.get("files") ?? ""), folder) : [];
  const cleanUp = () => { if (hasFiles) after(() => removeFolder(folder)); };

  if (!(POST_KINDS as readonly string[]).includes(kind)) { cleanUp(); return fail(fd, "Please choose the type of post."); }
  if (title.length < 3) { cleanUp(); return fail(fd, "Please write a title (at least 3 letters)."); }
  if (!body) { cleanUp(); return fail(fd, "Please write the message."); }
  if (files === null || !(await filesExist(folder, files))) { cleanUp(); return fail(fd, "Some files didn't upload. Please add them again."); }

  const row = {
    ...(hasFiles ? { id: folder } : {}),
    title, body, kind, is_pinned, files,
    show_until: kind === "blood" ? daysFromToday(7) : null,
  };
  const { error } = await supabase.from("announcements").insert(row);
  if (error) { cleanUp(); return fail(fd, "Could not post. Please try again."); }
  if (notify)
    after(() => sendPush({ everyone: true }, { title: `${KIND_EMOJI[kind]} ${title}`, body, url: "/home/news", tag: "news" }));
  refreshCommunity();
  return { ok: files.length ? `Posted with ${files.length} ${files.length === 1 ? "file" : "files"}. Everyone can see it now.` : "Posted. Everyone can see it now." };
}

export async function deleteAnnouncement(_: FormState, fd: FormData): Promise<FormState> {
  const { supabase } = await requireAdmin();
  const id = uuid(fd, "id");
  if (!id) return fail(fd, "Not found.");
  const { error } = await supabase.from("announcements").delete().eq("id", id);
  if (error) return fail(fd, "Could not delete.");
  after(() => removeFolder(id));
  refreshCommunity();
  return { ok: "Deleted" };
}

/** Take a post off the moving bar (it stays in the news list) */
export async function hideFromBar(_: FormState, fd: FormData): Promise<FormState> {
  const { supabase } = await requireAdmin();
  const id = uuid(fd, "id");
  if (!id) return fail(fd, "Not found.");
  const { error } = await supabase.from("announcements").update({ show_until: daysFromToday(-1), is_pinned: false }).eq("id", id);
  if (error) return fail(fd, "Could not change it.");
  refreshCommunity();
  return { ok: "Removed from the dashboard bar." };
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

/** A family gets one-time upload links for photos / videos / PDFs on a problem report */
export async function prepareComplaintUpload(list: { type: string; size: number }[]):
  Promise<{ folder: string; slots: { path: string; url: string }[] } | { error: string }> {
  const { supabase, user } = await requireMember();
  const { data: house } = await supabase.from("households").select("id").eq("owner_id", user.id).maybeSingle();
  if (!house) return { error: "Please add your house details first." };
  if (!Array.isArray(list) || list.length < 1 || list.length > MAX_COMPLAINT_FILES)
    return { error: `You can add up to ${MAX_COMPLAINT_FILES} files.` };
  const folder = `${house.id}/${crypto.randomUUID()}`;
  const storage = createAdminClient().storage.from(COMPLAINT_BUCKET);
  const slots: { path: string; url: string }[] = [];
  for (const f of list) {
    const ext = COMPLAINT_TYPES[String(f?.type)];
    if (!ext) return { error: "Only photos, videos (MP4/MOV) and PDF files can be added." };
    if (!(Number(f.size) > 0) || Number(f.size) > MAX_COMPLAINT_MB * 1024 * 1024)
      return { error: `Each file must be smaller than ${MAX_COMPLAINT_MB} MB. For videos, record 30 seconds or less.` };
    const path = `${folder}/${crypto.randomUUID()}.${ext}`;
    const { data, error } = await storage.createSignedUploadUrl(path);
    if (error || !data) return { error: "Could not get ready to upload. Please try again." };
    slots.push({ path, url: data.signedUrl });
  }
  return { folder, slots };
}

export async function createComplaint(_: FormState, fd: FormData): Promise<FormState> {
  const { supabase, user, profile } = await requireMember();
  const category = text(fd, "category", 20);
  const title = text(fd, "title", 120);
  const description = String(fd.get("description") ?? "").trim().slice(0, 1000) || null;
  const folder = String(fd.get("folder") ?? "");
  const { data: house } = await supabase.from("households").select("id, house_name").eq("owner_id", user.id).maybeSingle();
  if (!house) return fail(fd, "Please add your house details first.");
  // Only ever touch files inside THIS family's own folder
  const okFolder = new RegExp(`^${house.id}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$`).test(folder);
  const cleanUp = () => { if (okFolder) after(() => removeComplaintFolder(folder)); };
  if (!(COMPLAINT_CATEGORIES as readonly string[]).includes(category)) { cleanUp(); return fail(fd, "Please choose a type."); }
  if (title.length < 3) { cleanUp(); return fail(fd, "Please say in a few words what the problem is."); }
  const files = okFolder ? readComplaintFiles(String(fd.get("files") ?? ""), folder) : [];
  if (files === null || !(await complaintFilesExist(folder, files))) { cleanUp(); return fail(fd, "Some files didn't upload. Please add them again."); }
  const { error } = await supabase.from("complaints").insert({ household_id: house.id, category, title, description, files });
  if (error) { cleanUp(); return fail(fd, "Could not send. Please try again."); }
  after(() => sendPush({ admins: true }, {
    title: `🛠 New request: ${category}`,
    body: `${title}${files.length ? ` (${files.length} ${files.length === 1 ? "file" : "files"})` : ""} — ${profile.full_name}, ${house.house_name}`,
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

/* ----------------------------- Blood requests ----------------------------- */

/** A family asks for blood. Only admins see it until they call and check. */
export async function createBloodRequest(_: FormState, fd: FormData): Promise<FormState> {
  const { supabase, user, profile } = await requireMember();
  const patient_name = text(fd, "patient_name", 80);
  const blood_group = text(fd, "blood_group", 3);
  const units = Math.min(20, Math.max(1, Number.parseInt(String(fd.get("units") ?? "1"), 10) || 1));
  const hospital = text(fd, "hospital", 150);
  const needed_on = readDateParts(fd, "need");
  const contact_phone = readMobile(fd, "contact_phone");
  const note = String(fd.get("note") ?? "").trim().slice(0, 500) || null;

  if (patient_name.length < 2) return fail(fd, "Please write the patient's name.");
  if (!(BLOOD_GROUPS as readonly string[]).includes(blood_group)) return fail(fd, "Please choose the blood group.");
  if (hospital.length < 2) return fail(fd, "Please write the hospital name.");
  if (!needed_on) return fail(fd, "Please choose when the blood is needed (day, month and year).");
  if (needed_on < daysFromToday(0)) return fail(fd, "That date has already passed.");
  if (!contact_phone) return fail(fd, contact_phone === false ? MOBILE_ERROR : "Please give a phone number the committee can call.");

  const { data: house } = await supabase.from("households").select("id, house_name").eq("owner_id", user.id).maybeSingle();
  if (!house) return fail(fd, "Please add your house details first.");
  const { count } = await supabase.from("blood_requests").select("id", { count: "exact", head: true })
    .eq("household_id", house.id).eq("status", "pending");
  if ((count ?? 0) >= 3) return fail(fd, "You already have 3 requests waiting. The committee will call you soon.");

  const { error } = await supabase.from("blood_requests")
    .insert({ household_id: house.id, patient_name, blood_group, units, hospital, needed_on, contact_phone, note });
  if (error) return fail(fd, "Could not send. Please try again.");
  after(() => sendPush({ admins: true }, {
    title: `🩸 Blood request: ${blood_group}`,
    body: `${patient_name} at ${hospital} — from ${profile.full_name}, ${house.house_name}. Please call and check.`,
    url: "/admin/community/blood",
    tag: "blood",
  }));
  refreshCommunity();
  redirect("/home/help?blood=1");
}

/** After calling the family: share the request with everyone as "Blood needed" news */
export async function shareBloodRequest(_: FormState, fd: FormData): Promise<FormState> {
  const { supabase } = await requireAdmin();
  const id = uuid(fd, "id");
  const title = text(fd, "title", 120);
  const body = String(fd.get("body") ?? "").trim().slice(0, 2000);
  const notify = fd.get("notify") === "on";
  if (!id) return fail(fd, "Not found.");
  if (title.length < 3 || !body) return fail(fd, "Please write the title and message.");

  const { data: req } = await supabase.from("blood_requests").select("id, status, needed_on, households(owner_id)")
    .eq("id", id).maybeSingle<{ id: string; status: string; needed_on: string; households: { owner_id: string } | null }>();
  if (!req) return fail(fd, "Not found.");
  if (req.status !== "pending") return fail(fd, "This request was already handled.");

  const show_until = req.needed_on > daysFromToday(0) ? req.needed_on : daysFromToday(1);
  const { data: post, error } = await supabase.from("announcements")
    .insert({ title, body, kind: "blood", is_pinned: true, show_until }).select("id").single();
  if (error || !post) return fail(fd, "Could not share. Please try again.");
  await supabase.from("blood_requests").update({ status: "shared", announcement_id: post.id }).eq("id", id);

  if (notify) after(() => sendPush({ everyone: true }, { title: `🩸 ${title}`, body, url: "/home/news", tag: "blood" }));
  const owner = req.households?.owner_id;
  if (owner)
    after(() => sendPush({ userIds: [owner] }, {
      title: "Your blood request was shared", body: "All families can now see it. We hope you find a donor soon.",
      url: "/home/help", tag: `blood-${id}`,
    }));
  refreshCommunity();
  redirect("/admin/community/blood?done=shared");
}

/** Not shared (e.g. couldn't confirm), or blood has been arranged (closes the news too) */
export async function closeBloodRequest(_: FormState, fd: FormData): Promise<FormState> {
  const { supabase } = await requireAdmin();
  const id = uuid(fd, "id");
  const to = text(fd, "to", 10);
  const admin_note = optionalText(fd, "admin_note", 500);
  if (!id || (to !== "declined" && to !== "closed")) return fail(fd, "Not found.");
  const { data: req, error } = await supabase.from("blood_requests").update({ status: to, admin_note }).eq("id", id)
    .select("announcement_id, households(owner_id)")
    .maybeSingle<{ announcement_id: string | null; households: { owner_id: string } | null }>();
  if (error || !req) return fail(fd, "Could not save.");
  if (to === "closed" && req.announcement_id) {
    const post = await supabase.from("announcements").select("title").eq("id", req.announcement_id).maybeSingle();
    const oldTitle = String(post.data?.title ?? "");
    await supabase.from("announcements").update({
      show_until: daysFromToday(-1), is_pinned: false,
      ...(oldTitle && !oldTitle.startsWith("✅") ? { title: `✅ Arranged: ${oldTitle}`.slice(0, 120) } : {}),
    }).eq("id", req.announcement_id);
  }
  const owner = req.households?.owner_id;
  if (owner)
    after(() => sendPush({ userIds: [owner] }, {
      title: to === "closed" ? "Blood request closed" : "About your blood request",
      body: admin_note ?? (to === "closed" ? "Marked as arranged by the committee." : "The committee could not share it. Please call them."),
      url: "/home/help", tag: `blood-${id}`,
    }));
  refreshCommunity();
  redirect(`/admin/community/blood?done=${to}`);
}
