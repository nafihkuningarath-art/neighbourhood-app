"use server";

import { emailForAll, readEmail, sendCodeEmail } from "@/lib/email";
import { callerIp, underLimit } from "@/lib/limit";
import { isConfirmed, markConfirmed, newCode, rememberCode, sentCode } from "@/lib/register-email";

type Result = { status: "sent" | "confirmed" } | { status: "error"; error: string; again?: boolean };
const error = (text: string, again = false): Result => ({ status: "error", error: text, again });

/** Registration: emails a 6-digit code to the address the person typed */
export async function sendRegisterCode(raw: string): Promise<Result> {
  const email = readEmail(String(raw ?? ""));
  if (!email) return error("Please type a correct email address first.");
  if (!emailForAll()) return error("Email codes are not switched on yet. Please ask the committee.");
  if (await isConfirmed(email)) return { status: "confirmed" };
  // limits, so nobody can use the app to fill other people's inboxes
  if (!(await underLimit("regmail", email, 5))) return error("5 codes were already sent to this email. Please check the spam folder, or try again after an hour.");
  if (!(await underLimit("regip", await callerIp(), 30))) return error("Too many codes from this connection. Please try again after an hour.");
  if (!(await underLimit("regall", "everyone", 150))) return error("Many people are registering right now. Please try again after some time.");
  const code = newCode();
  if (!(await sendCodeEmail(email, code, "verify"))) return error("Could not send the email. Please check the spelling and try again.");
  await rememberCode(email, code);
  return { status: "sent" };
}

/** Registration: checks the code typed by the person (5 tries for each code) */
export async function checkRegisterCode(raw: string, typed: string): Promise<Result> {
  const email = readEmail(String(raw ?? ""));
  if (!email) return error("Please type a correct email address first.");
  if (await isConfirmed(email)) return { status: "confirmed" };
  const sent = await sentCode(email);
  if (!sent) return error("This code has expired. Please send a new one.", true);
  if (!(await underLimit("regtry", sent.id, 5, 15))) return error("Too many wrong tries. Please send a new code.", true);
  if (!sent.matches(String(typed ?? "").trim())) return error("Wrong code. Please check the email and type it again.");
  await markConfirmed(email);
  return { status: "confirmed" };
}
