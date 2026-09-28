import { NextResponse } from "next/server";
import { getMe } from "@/lib/auth";
import { ageFrom, showDate, showMobile } from "@/lib/format";
import type { Household, Member } from "@/lib/types";

type Row = Household & { owner: { full_name: string; mobile: string } | null; members: Member[] };

/** Stops Excel from running formulas hidden in names (CSV injection) */
function cell(v: unknown) {
  let s = v == null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return `"${s.replace(/"/g, '""')}"`;
}

/** Phone as text, e.g. ="+91 98765 43210", so Excel shows it as typed (not 9.19877E+11 or a formula) */
function phoneCell(m: string | null | undefined) {
  const s = showMobile(m);
  if (!s || !/^[+0-9 ]+$/.test(s)) return cell(s);
  return `"=""${s}"""`;
}

/** Short codes like house numbers as text, so Excel doesn't turn "12/3" into a date */
function textCell(v: string | null | undefined) {
  const s = v ?? "";
  if (!s || !/^[A-Za-z0-9 /._-]+$/.test(s)) return cell(s);
  return `"=""${s}"""`;
}

/** Date as text dd/mm/yyyy, so Excel never swaps day and month */
function dateCell(d: string | null | undefined) {
  if (!d) return cell("");
  return `"=""${showDate(d)}"""`;
}

export async function GET() {
  const { supabase, profile } = await getMe();
  if (!profile || profile.role !== "admin" || profile.status !== "approved" || !profile.is_active)
    return new NextResponse("Not allowed", { status: 403 });

  const { data, error } = await supabase
    .from("households").select("*, owner:profiles(full_name, mobile), members(*)").order("house_number").returns<Row[]>();
  if (error) return new NextResponse("Could not export", { status: 500 });
  await supabase.rpc("log_admin_action", { p_action: "export_data", p_record: null });

  const header = ["Family ID", "House no.", "House name", "Address", "Area", "Registered by", "Owner mobile", "Extra contact",
    "Member name", "Relation", "Gender", "Date of birth", "Age", "Member mobile", "Blood group", "Volunteer", "Can help with", "Job / studies", "Notes"];
  const lines = [header.map(cell).join(",")];
  for (const h of data ?? []) {
    const base = [
      textCell(h.family_code), textCell(h.house_number), cell(h.house_name), cell(h.address), cell(h.local_area), cell(h.owner?.full_name),
      phoneCell(h.owner?.mobile), phoneCell(h.extra_contact),
    ];
    if (h.members.length === 0) lines.push([...base, ...Array(11).fill(cell(""))].join(","));
    for (const m of h.members)
      lines.push([
        ...base, cell(m.full_name), cell(m.relation), cell(m.gender), dateCell(m.date_of_birth), cell(ageFrom(m.date_of_birth)),
        phoneCell(m.mobile), cell(m.blood_group), cell(m.is_volunteer ? "Yes" : ""), cell(m.volunteer_skills),
        cell(m.occupation), cell(m.notes),
      ].join(","));
  }

  const date = new Date().toISOString().slice(0, 10);
  return new NextResponse("﻿" + lines.join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="pazhanjana-care-data-${date}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
