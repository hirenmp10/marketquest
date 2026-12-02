import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { runSchedule } from "@/lib/notifications";

export const maxDuration = 60;
export async function GET(req: NextRequest) {
  const a = Buffer.from(req.headers.get("authorization") || ""),
    key = process.env.CRON_SECRET,
    b = Buffer.from("Bearer " + key);
  if (!key || a.length !== b.length || !timingSafeEqual(a, b))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const result = await runSchedule(new Date());
  return NextResponse.json(result, {
    status: result.failed ? 503 : 200,
    headers: { "Cache-Control": "no-store" },
  });
}
