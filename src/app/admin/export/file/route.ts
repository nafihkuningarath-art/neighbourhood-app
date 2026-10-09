import { after, NextResponse, type NextRequest } from "next/server";
import { getMe, isApproved } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { alertOwner } from "@/lib/owner";
import { fileDate, lockedWorkbook, stamp } from "@/lib/excel";
import { housesSheet } from "@/lib/export-data";

function back(req: NextRequest, e: string) {
  return NextResponse.redirect(new URL(`/admin/download?e=${e}`, req.url), 303);
}

/** Download everything as an Excel file. The export password is asked here, before the download; the file itself opens freely (Google Sheets cannot open locked files). */
export async function POST(req: NextRequest) {
  // Only accept the form from our own site
  const origin = req.headers.get("origin");
  if (!origin || new URL(origin).host !== req.nextUrl.host) return new NextResponse("Not allowed", { status: 403 });

  const { supabase, user, profile, open } = await getMe();
  if (!user || !open || !isApproved(profile) || profile?.role !== "admin") return new NextResponse("Not allowed", { status: 403 });

  const admin = createAdminClient();
  const { data: plain } = await admin.rpc("sys_export_is_plain");
  const password = String((await req.formData()).get("password") ?? "");
  if (plain !== true) {
    const { data: check } = await admin.rpc("sys_check_export_password", { p_user: user.id, p_password: password });
    if (check !== "ok") {
      if (check === "locked" || check === "locked_owner") after(() => alertOwner("⚠️ Excel password locked", `${profile.full_name} typed the wrong export password too many times${check === "locked_owner" ? ". Downloads stay locked until you unlock them in the Owner console." : "."}`));
      return back(req, String(check ?? "error"));
    }
  }

  const sheet = await housesSheet(supabase);
  if (!sheet) return back(req, "error");
  const file = await lockedWorkbook([sheet], stamp(profile.full_name, profile.mobile), null);
  await supabase.rpc("log_admin_action", { p_action: "export_data", p_record: null });
  after(() => alertOwner("📥 Data downloaded", `${profile.full_name} downloaded the Excel file${plain === true ? " (no password asked)" : ""}`));

  return new NextResponse(new Uint8Array(file), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="pazhanchana-care-data-${fileDate()}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
