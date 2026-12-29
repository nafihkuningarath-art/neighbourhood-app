import { allowedLinks, type SahaiMode } from "./links";

/**
 * Built-in answers. Used ONLY when every AI service is busy or down, so Sahai never shows an error
 * for the common questions. Plain English, short, with the right buttons.
 */

type Rule = { re: RegExp; text: (m: SahaiMode) => string; links: (m: SahaiMode) => [string, string][] };

const rules: Rule[] = [
  {
    re: /forgot|forget|reset.*pass|pass.*(reset|lost)|marann|maranno/,
    text: (m) =>
      m === "public"
        ? "No problem. To get back into your account:\n1. Open the **Forgot password** page.\n2. Type your mobile number.\n3. Enter the 6-digit code sent to your recovery email.\n4. Choose a new password.\nIf you never added a recovery email, ask a committee admin to reset it for you."
        : "To change your password, open **Account** and use **Change password**. If you cannot log in, log out and use **Forgot password** on the login page, or ask a committee admin to reset it.",
    links: (m) => (m === "public" ? [["/forgot", "Forgot password"]] : [["/home/account", "Open Account"]]),
  },
  {
    re: /change.*pass|new pass|pass.*change/,
    text: () => "Open **Account**, then use **Change password**. Type your old password once and the new password twice, then save.",
    links: () => [["/home/account", "Open Account"]],
  },
  {
    re: /excel|export|spreadsheet|download.*data/,
    text: () =>
      "Open **Download data**, type the export password given by the owner, and the Excel file downloads. It has every person in one sheet. If you type the wrong password too many times, you are locked for a while and then only the owner can unlock it.",
    links: () => [["/admin/download", "Download data"]],
  },
  {
    re: /add.*(family|member|wife|husband|son|daughter|child|parent|people)|family member|kudumb|cherkk|ente aal/,
    text: (m) =>
      m === "waiting"
        ? "You must add every family member before the admin can approve you.\n1. Open **Add family member**.\n2. Type name, relation, gender and date of birth.\n3. Save. Repeat for each person until the count is complete."
        : "1. Open **My family**.\n2. Tap **Add member**.\n3. Fill name, relation, gender and date of birth. Mobile, blood group and photo are optional.\n4. Tap **Save**.",
    links: (m) => (m === "waiting" ? [["/pending/family/new", "Add family member"]] : [["/home/members/new", "Add member"]]),
  },
  {
    re: /regist|sign ?up|join|new account|create account|how.*start/,
    text: () =>
      "1. Open the **Register** page.\n2. Type your first and last name exactly as on your passport, your mobile number, a recovery email (tap **Send code** and type the 6-digit code from your inbox) and a password.\n3. Enter the invite code from the committee.\n4. Add your house details and family size, then take a clear selfie.\n5. Wait for admin approval. Meanwhile add all your family members.",
    links: () => [["/register", "Register now"]],
  },
  {
    re: /approv|waiting|pending|how long|why.*(cannot|can't|cant)/,
    text: (m) =>
      m === "admin"
        ? "Approve is locked until all family members up to the family size are added. Open **Requests**, open the family and check how many are missing. Only the owner can use Approve anyway."
        : "Your account waits for a committee admin to approve it, usually within a few days. Make sure every family member is added, because admins cannot approve until the count is complete.",
    links: (m) => (m === "admin" ? [["/admin/requests", "Open Requests"]] : m === "waiting" ? [["/pending/family", "My family"]] : []),
  },
  {
    re: /id card|family id|\bqr\b|pj code|\bid\b/,
    text: () => "Open **Family ID card**. It shows your family ID, the members and a QR code. Show it to the committee when they ask.",
    links: () => [["/home/id", "Open ID card"]],
  },
  {
    re: /blood|donor/,
    text: () => "To ask for blood, open **Need blood** and fill the patient details. An admin will call you to check first, then share it with all families.",
    links: () => [["/home/help/blood", "Need blood"]],
  },
  {
    re: /emergency|ambulance|police|fire|accident/,
    text: () => "In an emergency call the emergency number first. The committee's emergency contacts are in **Help**, and you can tap a number to call.",
    links: () => [["/home/help", "Open Help"]],
  },
  {
    re: /report|complain|problem|issue|repair|request/,
    text: () => "Open **Report a problem**, describe the issue, add photos if you like and send. Only your family and the admins can see it, and you can follow its status.",
    links: () => [["/home/help/new", "Report a problem"]],
  },
  {
    re: /news|event|announce|notice/,
    text: () => "Open **News** to see announcements and events from the committee.",
    links: () => [["/home/news", "Open News"]],
  },
  {
    re: /install|home screen|play store|app store|download.*app/,
    text: () => "Open the website in Chrome (Android) or Safari (iPhone), then choose **Add to Home screen** or **Install app** from the browser menu.",
    links: () => [],
  },
  {
    re: /(change|edit|correct|wrong).*name|name.*(change|edit|correct|wrong)/,
    text: () => "Open **Account** to change your own name. For a family member, open **My family**, tap the person and edit. The name changes everywhere.",
    links: () => [["/home/account", "Open Account"], ["/home/members", "My family"]],
  },
  {
    re: /^\s*(hi|hello|hai|hey|namaskaram|namaste|thanks|thank you|ok|okay)\b/,
    text: () => "Hello! Tell me what you want to do in PJ Care, for example register, add family members, or show the ID card.",
    links: () => [],
  },
];

function pack(text: string, links: [string, string][], mode: SahaiMode): string {
  const ok = allowedLinks(mode);
  const buttons = links.filter(([p]) => ok.includes(p)).slice(0, 2).map(([p, l]) => `[[go:${p}|${l}]]`);
  return [text, ...buttons].join("\n");
}

/** A short built-in answer for the question, or a polite "try again" with useful buttons */
export function faqAnswer(question: string, mode: SahaiMode): string {
  const q = question.toLowerCase();
  for (const r of rules) {
    if (r.re.test(q)) return pack(r.text(mode), r.links(mode), mode);
  }
  const start: [string, string][] =
    mode === "public" ? [["/register", "Register"], ["/login", "Login"]] : mode === "waiting" ? [["/pending", "My application"]] : [["/home", "Home"]];
  return pack("I am very busy right now, so I could not think this one through. Please ask again in a minute. You can also ask about registering, adding family, the ID card, news, blood or reporting a problem.", start, mode);
}
