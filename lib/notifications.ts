import { readOnboarding } from "./onboarding";
import { settle } from "./trading";
import { ensureDaily, prepareDaily } from "./daily";
import { aiConfiguration } from "./ai";
import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { dayIST, objectives } from "./curriculum";
import { mode, transaction, type Tx } from "./db";
import { assign, seed } from "./lessons";
import { learningPrivacy } from "./privacy";
export const timeZones = [
  "Asia/Kolkata",
  "Asia/Singapore",
  "Europe/London",
  "America/New_York",
  "UTC",
] as const;
type Preferences = {
  remind?: string;
  reminder?: string;
  zone?: string;
  emailRemind?: boolean;
  quietFrom?: string;
  quietUntil?: string;
};
export function reminderWindow(p: Preferences, date: Date) {
  const zone = timeZones.includes(p.zone as (typeof timeZones)[number])
    ? p.zone
    : "Asia/Kolkata";
  const clock = new Intl.DateTimeFormat("en-GB", {
    timeZone: zone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
  const start = p.quietFrom || "21:00",
    end = p.quietUntil || "08:00",
    quiet =
      start > end
        ? clock >= start || clock < end
        : clock >= start && clock < end;
  return {
    due: p.remind === "on" && clock >= (p.reminder || "18:00") && !quiet,
    day: new Intl.DateTimeFormat("en-CA", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date),
  };
}
export interface NotificationProvider {
  send(owner: string, body: string, key: string): Promise<void>;
}
export function emailProvider(): NotificationProvider | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
    service = process.env.SUPABASE_SERVICE_ROLE_KEY,
    token = process.env.RESEND_API_KEY,
    from = process.env.EMAIL_FROM;
  if (
    process.env.EMAIL_ENABLED !== "true" ||
    process.env.APP_MODE !== "hosted" ||
    !url ||
    !service ||
    !from ||
    !token
  )
    return null;
  return {
    async send(owner, body, key) {
      const { data, error } = await createClient(url, service, {
        auth: { persistSession: false, autoRefreshToken: false },
      }).auth.admin.getUserById(owner);
      if (error || !data.user?.email) throw Error("Recipient unavailable");
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        signal: AbortSignal.timeout(10000),
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
          "Idempotency-Key": key,
        },
        body: JSON.stringify({
          from,
          to: [data.user.email],
          subject: "Your MarketQuest learning reminder",
          text:
            body + " Change reminder preferences in your MarketQuest profile.",
        }),
      });
      if (!res.ok) throw Error("Email delivery unavailable");
    },
  };
}
export async function buildReminders(tx: Tx, date: Date) {
  await seed(tx);
  const hosted = mode() === "hosted";
  const all = await tx.rows<{
    id: string;
    adult: number;
    onboarded: number;
    preferences: string;
    has_learning: number | boolean;
    auth_metadata?: Record<string, unknown>;
  }>(
    `SELECT p.id,p.adult,p.onboarded,p.preferences,
      EXISTS(SELECT 1 FROM xp WHERE owner=p.id) AS has_learning
      ${hosted ? ", u.raw_app_meta_data AS auth_metadata" : ""}
      FROM profiles p
      ${hosted ? "JOIN auth.users u ON u.id::text=p.id" : ""}`,
  );
  const privacyByOwner = new Map(all.map((p) => [
    p.id,
    learningPrivacy(p.auth_metadata ?? {}, hosted ? process.env.NEXT_PUBLIC_SUPABASE_URL : undefined, date.getTime()),
  ]));
  for (const { owner } of await tx.rows<{ owner: string }>(
    "SELECT DISTINCT owner FROM orders WHERE status='pending'",
  )) {
    if (hosted && (!privacyByOwner.has(owner) || privacyByOwner.get(owner) === "suspended")) continue;
    await settle(tx, owner, Math.floor(date.getTime() / 60000));
  }
  let created = 0,
    prepared = 0;
  const candidates: { owner: string; day: string; attempted: string }[] = [];
  const deliveries: {
    owner: string;
    body: string;
    key: string;
    day: string;
  }[] = [];
  for (const p of all) {
    const privateLearning = privacyByOwner.get(p.id);
    if (privateLearning === "suspended") continue;
    const prefs = JSON.parse(p.preferences) as Preferences & { onboarding?: string };
    const tour = readOnboarding(prefs.onboarding);
    if (!p.onboarded && !p.has_learning && tour?.status !== "complete" && tour?.status !== "skipped") continue;
    const { due, day } = reminderWindow(prefs, date);
    const session = await ensureDaily(tx, p.id, day, prefs);
    if (session.prepared) prepared++;
    if (
      !privateLearning && p.adult && p.onboarded && aiConfiguration().tier === "paid" &&
      !session.opened &&
      !session.result &&
      JSON.parse(session.plan).source === "Offline curriculum studio"
    ) {
      const [job] = await tx.rows<{ finished: string }>(
        "SELECT finished FROM scheduled_jobs WHERE key=?",
        ["daily/" + p.id + "/" + day],
      );
      candidates.push({ owner: p.id, day, attempted: job?.finished || "" });
    }
    if (!due) continue;
    const [already] = await tx.rows(
      "SELECT day FROM notices WHERE owner=? AND kind=? AND day=?",
      [p.id, "lesson", day],
    );
    let body = "Your academy session is ready.";
    if (!already) {
      const done = new Set(
        (
          await tx.rows<{ event: string }>(
            "SELECT event FROM xp WHERE owner=?",
            [p.id],
          )
        ).map((x) => x.event),
      );
      const next =
        objectives.find((o) => !done.has("lesson/" + o.id)) ?? objectives[0];
      const lesson = await assign(tx, p.id, next.id);
      body = "Your next academy session is ready: " + lesson.title + ".";
      await tx.run("INSERT INTO notices VALUES(?,?,?,?)", [
        p.id,
        "lesson",
        day,
        body,
      ]);
      created++;
      if (new Date(day + "T12:00:00Z").getUTCDay() === 0) {
        const [weekly] = await tx.rows<{ n: number }>(
          "SELECT COUNT(*) AS n FROM xp WHERE owner=? AND created>=?",
          [p.id, dayIST(new Date(date.valueOf() - 6 * 86400000))],
        );
        await tx.run(
          "INSERT INTO notices VALUES(?,?,?,?) ON CONFLICT DO NOTHING",
          [
            p.id,
            "weekly",
            day,
            "Weekly review: " +
              weekly.n +
              " learning rewards. Revisit your due concepts in Quests.",
          ],
        );
      }
    }
    if (!privateLearning && p.adult && prefs.emailRemind) {
      const key = createHash("sha256")
        .update(p.id + "/" + day)
        .digest("hex");
      const [sent] = await tx.rows(
        "SELECT day FROM notices WHERE owner=? AND day=? AND kind=?",
        [p.id, day, "email-delivered"],
      );
      if (!sent) deliveries.push({ owner: p.id, body, key, day });
    }
  }
  await tx.run(
    "INSERT INTO scheduled_jobs VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET processed=scheduled_jobs.processed+excluded.processed,finished=excluded.finished",
    ["reminders/" + dayIST(date), date.toISOString(), created],
  );
  await tx.run(
    "INSERT INTO scheduled_jobs VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET processed=scheduled_jobs.processed+excluded.processed,finished=excluded.finished",
    ["adventures/" + dayIST(date), date.toISOString(), prepared],
  );
  return {
    created,
    prepared,
    deliveries,
    candidate: candidates.sort((a, b) =>
      a.attempted.localeCompare(b.attempted),
    )[0],
  };
}
export async function runSchedule(date: Date, provider = emailProvider()) {
  const { created, prepared, deliveries, candidate } = await transaction((tx) =>
    buildReminders(tx, date),
  );
  let delivered = 0,
    failed = 0;
  if (candidate) {
    const key = "daily/" + candidate.owner + "/" + candidate.day;
    try {
      await prepareDaily(candidate.owner, date, false);
      await transaction((tx) =>
        tx.run(
          "INSERT INTO scheduled_jobs VALUES(?,?,1) ON CONFLICT(key) DO UPDATE SET finished=excluded.finished,processed=scheduled_jobs.processed+1",
          [key, date.toISOString()],
        ),
      );
    } catch {
      failed++;
    }
  }
  if (provider)
    for (const d of deliveries) {
      try {
        const [eligible] = await transaction((tx) =>
          tx.rows<{ preferences: string; adult: number }>(
            "SELECT preferences,adult FROM profiles WHERE id=?",
            [d.owner],
          ),
        );
        if (!eligible?.adult || !JSON.parse(eligible.preferences).emailRemind)
          continue;
        await provider.send(
          d.owner,
          "Your MarketQuest session is ready. Open the academy to continue.",
          d.key,
        );
        await transaction((tx) =>
          tx.run("INSERT INTO notices VALUES(?,?,?,?) ON CONFLICT DO NOTHING", [
            d.owner,
            "email-delivered",
            d.day,
            "Email reminder sent.",
          ]),
        );
        delivered++;
      } catch {
        failed++;
      }
    }
  return { created, prepared, delivered, failed };
}
