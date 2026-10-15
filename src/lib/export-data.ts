import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ageFrom, showDate, showMobile } from "./format";
import { countryByIso } from "./countries";
import { HEALTH_LABEL, MARITAL_LABEL, WORK_LABEL, type Household, type Member, type Profile } from "./types";
import type { SheetData } from "./excel";

type Row = Household & {
  owner: Pick<Profile, "full_name" | "mobile" | "status"> | null;
  members: Member[];
};

const STATUS_LABEL: Record<string, string> = { pending: "Waiting for approval", approved: "Approved", rejected: "Rejected" };

/**
 * Everyone in one sheet, one row per person: the resident who registered ("Resident") and every
 * family member ("Family member"), plus residents who have not added a house yet.
 * Anything missing is left empty. The house number is the last column.
 */
export async function housesSheet(db: SupabaseClient): Promise<SheetData | null> {
  const [{ data, error }, { data: profiles, error: pErr }] = await Promise.all([
    db.from("households").select("*, owner:profiles(full_name, mobile, status), members(*)").order("house_name").returns<Row[]>(),
    db.from("profiles").select("id, full_name, mobile, status, role").eq("role", "resident").order("full_name")
      .returns<Pick<Profile, "id" | "full_name" | "mobile" | "status" | "role">[]>(),
  ]);
  if (error || pErr) return null;

  const header = ["Family ID", "PJ code", "Name", "Type", "Relation", "Gender", "Date of birth", "Age", "Mobile",
    "Marital status", "Health status", "Blood group", "Volunteer", "Can help with",
    "Work", "Work country", "Work city", "Job / studies", "Notes",
    "House name", "Address", "Area", "Extra contact", "Family size", "Account status", "House no."];
  const rows: (string | number | null)[][] = [];
  const withHouse = new Set<string>();

  for (const h of data ?? []) {
    withHouse.add(h.owner_id);
    const ownerMobile = h.owner?.mobile ?? null;
    const status = h.owner?.status ? STATUS_LABEL[h.owner.status] ?? h.owner.status : "";
    const place = [h.house_name, h.address, h.local_area, showMobile(h.extra_contact), h.family_size];
    const houseNo = h.house_number ?? "";

    const mine = h.members.find((m) => ownerMobile && m.mobile === ownerMobile);
    // The resident always gets a row, even if their own family record is missing
    if (!mine && h.owner) {
      rows.push([h.family_code, "", h.owner.full_name, "Resident", "", "", "", "", showMobile(ownerMobile),
        "", "", "", "", "", "", "", "", "", "", ...place, status, houseNo]);
    }
    const ordered = [...h.members].sort((a, b) => Number(b === mine) - Number(a === mine));
    for (const m of ordered) {
      const isResident = m === mine;
      rows.push([h.family_code, m.person_code, m.full_name, isResident ? "Resident" : "Family member", m.relation, m.gender,
        m.date_of_birth ? showDate(m.date_of_birth) : "", ageFrom(m.date_of_birth), showMobile(m.mobile),
        m.marital_status ? MARITAL_LABEL[m.marital_status] : "", m.health_status ? HEALTH_LABEL[m.health_status] : "",
        m.blood_group, m.is_volunteer ? "Yes" : "", m.volunteer_skills,
        m.work_status ? WORK_LABEL[m.work_status] : "", countryByIso(m.work_country)?.name ?? "", m.work_city,
        m.occupation, m.notes, ...place, isResident ? status : "", houseNo]);
    }
  }
  // Residents who have not added a house yet
  for (const p of profiles ?? []) {
    if (withHouse.has(p.id)) continue;
    rows.push(["", "", p.full_name, "Resident", "", "", "", "", showMobile(p.mobile), "", "", "", "", "", "", "", "", "", "",
      "", "", "", "", "", STATUS_LABEL[p.status] ?? p.status, ""]);
  }
  return {
    name: "People",
    header,
    rows: rows.map((r) => r.map((v) => (v === null || v === undefined ? "" : v))),
    widths: [11, 10, 26, 14, 16, 9, 13, 6, 18, 14, 26, 11, 10, 22, 16, 14, 16, 20, 24, 22, 26, 18, 18, 8, 20, 10],
  };
}
