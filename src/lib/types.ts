export type Role = "resident" | "admin";
export type Status = "pending" | "approved" | "rejected";

export type Profile = {
  id: string;
  full_name: string;
  mobile: string;
  role: Role;
  status: Status;
  is_active: boolean;
  consent_given: boolean;
  approved_by: string | null;
  approved_at: string | null;
  created_at: string;
  updated_at: string;
};

export type Household = {
  id: string;
  owner_id: string;
  house_name: string;
  house_number: string | null;
  address: string | null;
  local_area: string | null;
  extra_contact: string | null;
  family_size: number | null;
  family_size_first?: number | null;
  family_code: string | null;
  created_at: string;
  updated_at: string;
};

export type Member = {
  id: string;
  household_id: string;
  full_name: string;
  date_of_birth: string | null;
  gender: "Male" | "Female" | "Other" | null;
  relation: string;
  mobile: string | null;
  occupation: string | null;
  notes: string | null;
  blood_group: BloodGroup | null;
  marital_status: MaritalStatus | null;
  health_status: HealthStatus | null;
  is_volunteer: boolean;
  volunteer_skills: string | null;
  person_code: string;
  first_name: string | null;
  last_name: string | null;
  photo_path: string | null;
  work_status: WorkStatus | null;
  work_country: string | null;
  work_city: string | null;
  created_at: string;
  updated_at: string;
};

/** Wards / areas of the neighbourhood (house address dropdown) */
export const WARDS = [
  "Pazhanchana", "Mottammal", "Muthra", "Pazhayangadi", "Changan",
  "Village", "Kumicheel", "Ellath", "Mangode", "8/4 City",
] as const;

export const WORK_STATUSES = ["not_working", "local", "abroad"] as const;
export type WorkStatus = (typeof WORK_STATUSES)[number];
export const WORK_LABEL: Record<WorkStatus, string> = { not_working: "Not working", local: "Working in India", abroad: "Working abroad" };

/** 18 and over: work details */
export const ADULT_AGE = 18;

export const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"] as const;
export type BloodGroup = (typeof BLOOD_GROUPS)[number];

export const MARITAL_STATUSES = ["unmarried", "married", "widowed", "divorced", "separated"] as const;
export type MaritalStatus = (typeof MARITAL_STATUSES)[number];
export const MARITAL_LABEL: Record<MaritalStatus, string> = {
  unmarried: "Unmarried", married: "Married", widowed: "Widowed", divorced: "Divorced", separated: "Separated",
};

export const HEALTH_STATUSES = [
  "healthy", "diabetes", "blood_pressure", "heart", "asthma", "kidney", "cancer", "thyroid",
  "joint", "vision_hearing", "disability", "mental", "bedridden", "other",
] as const;
export type HealthStatus = (typeof HEALTH_STATUSES)[number];
export const HEALTH_LABEL: Record<HealthStatus, string> = {
  healthy: "No health problems", diabetes: "Diabetes (sugar)", blood_pressure: "High blood pressure", heart: "Heart disease",
  asthma: "Asthma / breathing problem", kidney: "Kidney disease", cancer: "Cancer", thyroid: "Thyroid problem",
  joint: "Joint / bone problem", vision_hearing: "Vision / hearing problem", disability: "Physical disability",
  mental: "Mental health condition", bedridden: "Bedridden / needs full-time care", other: "Other long-term illness",
};

export const POST_KINDS = ["news", "announcement", "urgent", "blood"] as const;
export type PostKind = (typeof POST_KINDS)[number];
export const POST_KIND_LABEL: Record<PostKind, string> = {
  news: "News", announcement: "Announcement", urgent: "Urgent", blood: "Blood needed",
};

/** A photo or PDF on a post. The file itself is in private storage. */
export type PostFile = { path: string; type: string; name: string };
export const MAX_POST_FILES = 4;
export const MAX_FILE_MB = 5;

export type Announcement = {
  id: string; title: string; body: string; is_pinned: boolean; created_at: string;
  kind: PostKind; files: PostFile[]; show_until: string | null;
};

export const BLOOD_STATUSES = ["pending", "shared", "declined", "closed"] as const;
export type BloodStatus = (typeof BLOOD_STATUSES)[number];
export const BLOOD_STATUS_LABEL: Record<BloodStatus, string> = {
  pending: "Committee checking", shared: "Shared with everyone", declined: "Not shared", closed: "Blood arranged",
};
export type BloodRequest = {
  id: string; household_id: string; patient_name: string; blood_group: BloodGroup; units: number;
  hospital: string; needed_on: string; contact_phone: string; note: string | null;
  status: BloodStatus; admin_note: string | null; announcement_id: string | null; created_at: string;
};

export type EventItem = {
  id: string; title: string; description: string | null; starts_at: string; location: string | null; created_at: string;
};

export const CONTACT_CATEGORIES = ["Ambulance", "Hospital", "Police", "Fire", "Committee", "Electricity", "Water", "Other"] as const;
export type EmergencyContact = {
  id: string; name: string; category: (typeof CONTACT_CATEGORIES)[number]; phone: string; notes: string | null; sort_order: number;
};

export const COMPLAINT_CATEGORIES = ["Street light", "Water", "Road", "Waste", "Drainage", "Electricity", "Other"] as const;
export const COMPLAINT_STATUSES = ["open", "in_progress", "resolved"] as const;
export type ComplaintStatus = (typeof COMPLAINT_STATUSES)[number];
export const STATUS_LABEL: Record<ComplaintStatus, string> = { open: "Open", in_progress: "In progress", resolved: "Solved" };
export type Complaint = {
  id: string; household_id: string; category: string; title: string; description: string | null;
  status: ComplaintStatus; admin_note: string | null; created_at: string; updated_at: string;
  files: PostFile[];
};

/** What every form action returns to the screen */
export type FormState = { error?: string; ok?: string; values?: Record<string, string> } | undefined;

export const RELATIONS = [
  "Head of family", "Wife", "Husband", "Son", "Daughter", "Father", "Mother",
  "Brother", "Sister", "Grandfather", "Grandmother", "Grandson", "Granddaughter",
  "Son-in-law", "Daughter-in-law", "Other",
] as const;

export const GENDERS = ["Male", "Female", "Other"] as const;
