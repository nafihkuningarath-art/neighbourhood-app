import { NextResponse, type NextRequest } from "next/server";

/** The old unlocked download is gone. Everything goes through the locked download page. */
export function GET(req: NextRequest) {
  return NextResponse.redirect(new URL("/admin/download", req.url), 303);
}
