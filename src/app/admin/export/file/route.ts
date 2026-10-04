import { after, NextResponse, type NextRequest } from "next/server";
import { getMe, isApproved } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { alertOwner } from "@/lib/owner";
import { fileDate, lockedWorkbook, stamp } from "@/lib/excel";
import { housesSheet } from "@/lib/export-data";

function back(req: NextRequest, e: string) {
  return NextResponse.redirect(new URL(`/admin/download?e=${e}`, req.url), 303);
}

/** Download everything as an Excel file locked with the export password */
export async function POST(req: NextRequest) {
  // Only accept the form from our own site
  const origin = req.headers.get("origin");
  if (!origin || new URL(origin).host !== req.nextUrl.host) return new NextResponse("Not allowed", { status: 403 });

  const { supabase, user, profile, open } = await getMe();
  if (!user || !open || !isApproved(profile) || profile?.role !== "admin") return new NextResponse("Not allowed", { status: 403 });

  const password = String((await req.formData()).get("password") ?? "");
  const { data: check } = await createAdminClient().rpc("sys_check_export_password", { p_user: user.id, p_password: password });
  if (check !== "ok") {
    if (check === "locked") after(() => alertOwner("⚠️ Excel password locked", `${profile.full_name} typed the wrong export password 5 times`));
    return back(req, String(check ?? "error"));
  }

  const sheet = await housesSheet(supabase);
  if (!sheet) return back(req, "error");
  const file = await lockedWorkbook([sheet], stamp(profile.full_name, profile.mobile), password);
  await supabase.rpc("log_admin_action", { p_action: "export_data", p_record: null });
  after(() => alertOwner("📥 Data downloaded", `${profile.full_name} downloaded the Excel file`));

  return new NextResponse(new Uint8Array(file), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="pazhanchana-care-data-${fileDate()}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
