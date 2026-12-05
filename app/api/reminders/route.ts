import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { transaction } from "@/lib/db";
import { dayIST } from "@/lib/curriculum";
import { runSchedule } from "@/lib/notifications";

export const maxDuration = 60;
export async function GET(req: NextRequest) {
  const a = Buffer.from(req.headers.get("authorization") || ""),
    key = process.env.CRON_SECRET,
    b = Buffer.from("Bearer " + key);
  if (!key || a.length !== b.length || !timingSafeEqual(a, b))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const now = new Date();
  try {
    const result = await runSchedule(now);
    if (!result.failed && req.headers.get("user-agent") === "vercel-cron/1.0") {
      await transaction((tx) =>
        tx.run(
          "INSERT INTO scheduled_jobs VALUES(?,?,?) ON CONFLICT(key) DO NOTHING",
          ["vercel-cron/adventures/" + dayIST(now), now.toISOString(), result.prepared],
        ),
      );
    }
    return NextResponse.json(result, {
      status: result.failed ? 503 : 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    console.error("MarketQuest daily automation did not complete");
    await transaction((tx) =>
      tx.run(
        "INSERT INTO scheduled_jobs VALUES(?,?,1) ON CONFLICT(key) DO UPDATE SET finished=excluded.finished,processed=scheduled_jobs.processed+1",
        ["adventure-errors/" + dayIST(now), now.toISOString()],
      ),
    ).catch(() => {});
    return NextResponse.json(
      { error: "Daily preparation unavailable" },
      {
        status: 503,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }
}
