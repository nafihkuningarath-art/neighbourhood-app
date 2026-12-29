import { NextResponse, type NextRequest } from "next/server";
import { ownerGate, ownerLog } from "@/lib/owner";
import { createAdminClient } from "@/lib/supabase/admin";
import { fileDate, lockedWorkbook, stamp, type SheetData } from "@/lib/excel";
import { housesSheet } from "@/lib/export-data";
import { fetchAll } from "@/lib/fetch-all";
import { auditLabel } from "@/lib/audit";
import { showDate, showDateTime, showMobile } from "@/lib/format";
import type { Profile } from "@/lib/types";

/** Owner-only full backup, locked with the owner passcode */
export async function POST(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (!origin || new URL(origin).host !== req.nextUrl.host) return new NextResponse("Not found", { status: 404 });

  const gate = await ownerGate(); // 404 for anyone who is not the owner
  if (!gate.unlocked) return NextResponse.redirect(new URL("/owner", req.url), 303);

  const passcode = String((await req.formData()).get("passcode") ?? "");
  const admin = createAdminClient();
  const { data: check } = await admin.rpc("sys_owner_check", { p_owner: gate.user.id, p_code: passcode });
  if (check !== "ok") return NextResponse.redirect(new URL("/owner", req.url), 303);

  const [houses, { data: people }, { data: complaints }, { data: invites }, logs, { data: blood }] = await Promise.all([
    housesSheet(admin),
    admin.from("profiles").select("*").order("created_at").returns<Profile[]>(),
    admin.from("complaints").select("category, title, description, status, admin_note, created_at, households(house_name, family_code)")
      .order("created_at", { ascending: false }),
    admin.from("invites").select("label, mobile, created_at, expires_at, used_at, revoked_at, created_by").order("created_at", { ascending: false }),
    fetchAll<{ action: string; table_name: string; actor_id: string | null; record_id: string | null; created_at: string }>((a, b) =>
      admin.from("audit_logs").select("action, table_name, actor_id, record_id, created_at").order("created_at", { ascending: false }).order("id", { ascending: false }).range(a, b), 5000),
    admin.from("blood_requests").select("*, households(house_name, family_code)").order("created_at", { ascending: false }),
  ]);
  const name = new Map((people ?? []).map((p) => [p.id, p.full_name]));

  const sheets: SheetData[] = [];
  if (houses) sheets.push(houses);
  sheets.push({
    name: "Accounts",
    header: ["Name", "Mobile", "Role", "Status", "Active", "Registered", "Approved"],
    rows: (people ?? []).map((p) => [p.full_name, showMobile(p.mobile), p.role, p.status, p.is_active ? "Yes" : "No",
      showDateTime(p.created_at), p.approved_at ? showDateTime(p.approved_at) : ""]),
    widths: [24, 18, 10, 11, 8, 20, 20],
  });
  type C = { category: string; title: string; description: string | null; status: string; admin_note: string | null; created_at: string;
    households: { house_name: string; family_code: string | null } | null };
  sheets.push({
    name: "Requests",
    header: ["Date", "House", "Family ID", "Type", "Problem", "Details", "Status", "Committee reply"],
    rows: ((complaints ?? []) as unknown as C[]).map((c) => [showDateTime(c.created_at), c.households?.house_name, c.households?.family_code,
      c.category, c.title, c.description, c.status, c.admin_note]),
    widths: [20, 20, 10, 14, 30, 30, 12, 30],
  });
  type B = { created_at: string; patient_name: string; blood_group: string; units: number; hospital: string; needed_on: string;
    contact_phone: string; status: string; admin_note: string | null; households: { house_name: string; family_code: string | null } | null };
  sheets.push({
    name: "Blood requests",
    header: ["Date", "House", "Family ID", "Patient", "Group", "Units", "Hospital", "Needed on", "Phone", "Status", "Committee note"],
    rows: ((blood ?? []) as unknown as B[]).map((b) => [showDateTime(b.created_at), b.households?.house_name, b.households?.family_code,
      b.patient_name, b.blood_group, b.units, b.hospital, showDate(b.needed_on), showMobile(b.contact_phone), b.status, b.admin_note]),
    widths: [20, 20, 10, 20, 7, 6, 24, 12, 18, 10, 30],
  });
  sheets.push({
    name: "Invites",
    header: ["For", "Mobile", "Made by", "Made on", "Expires", "Used", "Cancelled"],
    rows: (invites ?? []).map((i) => [i.label, showMobile(i.mobile), name.get(i.created_by ?? "") ?? "", showDateTime(i.created_at),
      showDateTime(i.expires_at), i.used_at ? showDateTime(i.used_at) : "", i.revoked_at ? showDateTime(i.revoked_at) : ""]),
    widths: [24, 18, 20, 20, 20, 20, 20],
  });
  sheets.push({
    name: "Activity log",
    header: ["When", "Who", "What", "About"],
    rows: logs.map((l) => [showDateTime(l.created_at), name.get(l.actor_id ?? "") ?? "System",
      auditLabel(l.action, l.table_name), l.record_id ? name.get(l.record_id) ?? "" : ""]),
    widths: [20, 22, 30, 24],
  });

  const file = await lockedWorkbook(sheets, stamp(gate.profile?.full_name ?? "Owner", gate.profile?.mobile ?? ""), passcode);
  await ownerLog(gate.user.id, "backup_downloaded");
  return new NextResponse(new Uint8Array(file), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="pazhanchana-care-full-backup-${fileDate()}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
