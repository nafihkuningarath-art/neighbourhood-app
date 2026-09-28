import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";

/**
 * Called once a day by Vercel Cron (see vercel.json) so the free Supabase
 * project never pauses. Vercel sends "Authorization: Bearer <CRON_SECRET>".
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`)
    return new NextResponse("Unauthorized", { status: 401, headers: { "Cache-Control": "no-store" } });

  // Publishable key only, no login cookies
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { error } = await supabase.rpc("ping");
  if (error) return NextResponse.json({ ok: false }, { status: 500, headers: { "Cache-Control": "no-store" } });

  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
