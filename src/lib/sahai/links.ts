/** Who Sahai is talking to. Decided on the server from the login, never from the browser. */
export type SahaiMode = "public" | "waiting" | "resident" | "admin";

/** Pages Sahai may offer as a button. Anything else is dropped, so it can never send people to a made-up page. */
const PUBLIC = ["/login", "/register", "/forgot"];
const WAITING = ["/pending", "/pending/family", "/pending/family/new"];
const RESIDENT = [
  "/home", "/home/members", "/home/members/new", "/home/household", "/home/id", "/home/news",
  "/home/help", "/home/help/blood", "/home/help/new", "/home/account",
];
const ADMIN = [
  "/admin", "/admin/requests", "/admin/households", "/admin/households/new", "/admin/residents", "/admin/community",
  "/admin/community/announcements", "/admin/community/events", "/admin/community/complaints", "/admin/community/blood",
  "/admin/community/contacts", "/admin/community/directory", "/admin/community/reports", "/admin/community/work",
  "/admin/invites", "/admin/download", "/admin/settings", "/admin/activity",
];

export function allowedLinks(mode: SahaiMode): string[] {
  if (mode === "admin") return [...ADMIN, ...RESIDENT];
  if (mode === "resident") return RESIDENT;
  if (mode === "waiting") return WAITING;
  return PUBLIC;
}

/** First thing Sahai says, and the quick questions shown as buttons */
export function starters(mode: SahaiMode): string[] {
  switch (mode) {
    case "admin":
      return ["How do I approve a request?", "How do I download the Excel?", "Why can't I approve someone?"];
    case "resident":
      return ["How do I add my family?", "Show my ID card", "How do I change my password?"];
    case "waiting":
      return ["Why is my account waiting?", "How do I add my family?", "How long will approval take?"];
    default:
      return ["How do I register?", "I forgot my password", "What is Pazhanchana Care?"];
  }
}
