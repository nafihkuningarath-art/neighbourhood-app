import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ageFrom, showDate, showMobile } from "./format";
import type { Household, Member } from "./types";
import type { SheetData } from "./excel";

type Row = Household & { owner: { full_name: string; mobile: string } | null; members: Member[] };

/** Houses and their family members, one row per person (the same sheet admins download) */
export async function housesSheet(db: SupabaseClient): Promise<SheetData | null> {
  const { data, error } = await db
    .from("households").select("*, owner:profiles(full_name, mobile), members(*)").order("house_number").returns<Row[]>();
  if (error) return null;
  const header = ["Family ID", "House no.", "House name", "Address", "Area", "Registered by", "Owner mobile", "Extra contact",
    "Member name", "Relation", "Gender", "Date of birth", "Age", "Member mobile", "Blood group", "Volunteer", "Can help with",
    "Job / studies", "Notes"];
  const rows: (string | number | null)[][] = [];
  for (const h of data ?? []) {
    const base = [h.family_code, h.house_number, h.house_name, h.address, h.local_area, h.owner?.full_name ?? "",
      showMobile(h.owner?.mobile), showMobile(h.extra_contact)];
    if (h.members.length === 0) rows.push([...base, ...Array(11).fill("")]);
    for (const m of h.members)
      rows.push([...base, m.full_name, m.relation, m.gender, m.date_of_birth ? showDate(m.date_of_birth) : "",
        ageFrom(m.date_of_birth), showMobile(m.mobile), m.blood_group, m.is_volunteer ? "Yes" : "", m.volunteer_skills,
        m.occupation, m.notes]);
  }
  return { name: "Houses and members", header, rows, widths: [11, 10, 22, 26, 18, 22, 18, 18, 24, 16, 9, 13, 6, 18, 11, 10, 22, 20, 24] };
}
