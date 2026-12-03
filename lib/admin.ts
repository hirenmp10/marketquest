import { aiConfiguration } from "./ai";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { isAdmin } from "./identity";
import { DomainError, type Tx } from "./db";
import { lessonSchema } from "./lessons";
const short = z.string().trim().min(1).max(80);
export async function administer(tx: Tx, id: string, data: unknown) {
  if (!isAdmin(id)) throw new DomainError("Administrator access required", 403);
  const p = z
    .object({
      action: z.enum([
        "list",
        "approve",
        "reject",
        "xp",
        "provider",
        "reference",
        "edit",
        "resolve",
        "suspend",
        "scenario",
        "enrolment",
      ]),
      value: z.string().max(2000).default(""),
      key: z.string().max(80).default(""),
    })
    .parse(data);
  if (p.action === "approve" || p.action === "reject") {
    const [r] = await tx.rows<{ body: string }>(
      "SELECT body FROM lessons WHERE id=? AND status='pending'",
      [p.key],
    );
    if (!r) throw new DomainError("Draft unavailable");
    lessonSchema.parse(JSON.parse(r.body));
    await tx.run("UPDATE lessons SET status=? WHERE id=?", [
      p.action === "approve" ? "approved" : "rejected",
      p.key,
    ]);
  }
  if (p.action === "xp" || p.action === "provider") {
    const val =
      p.action === "xp"
        ? String(z.coerce.number().int().min(1).max(100).parse(p.value))
        : z.enum(["true", "false"]).parse(p.value);
    await tx.run(
      "INSERT INTO settings VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
      [p.action === "xp" ? "lesson_xp" : "ai_disabled", val],
    );
  }
  if (p.action === "enrolment")
    await tx.run("UPDATE settings SET value=? WHERE key='league_enrolment'", [
      z.enum(["enabled", "paused"]).parse(p.value),
    ]);
  if (p.action === "scenario") {
    const scenario = z
      .object({
        name: short,
        seed: z.number().int().min(0).max(99999),
        start: z.number().int().min(0).max(720),
        lesson: z.string().min(10).max(250),
      })
      .parse(JSON.parse(p.value));
    await tx.run("INSERT INTO scenarios VALUES(?,?,?,?,?)", [
      randomUUID(),
      scenario.name,
      scenario.seed,
      scenario.start,
      scenario.lesson,
    ]);
  }
  if (p.action === "edit") {
    const [draft] = await tx.rows<{ body: string }>(
      "SELECT body FROM lessons WHERE id=? AND status='pending'",
      [p.key],
    );
    if (!draft) throw new DomainError("Draft unavailable");
    const updated = lessonSchema.parse({
      ...JSON.parse(draft.body),
      explanation: z.string().min(20).max(1800).parse(p.value),
    });
    await tx.run("UPDATE lessons SET body=? WHERE id=?", [
      JSON.stringify(updated),
      p.key,
    ]);
  }
  if (p.action === "resolve" || p.action === "suspend") {
    const [r] = await tx.rows<{ league: string }>(
      "SELECT league FROM reports WHERE id=? AND status='open'",
      [p.key],
    );
    if (!r) throw new DomainError("Open report required");
    if (p.action === "suspend")
      await tx.run(
        "INSERT INTO suspended_leagues VALUES(?) ON CONFLICT DO NOTHING",
        [r.league],
      );
    await tx.run("UPDATE reports SET status='resolved' WHERE id=?", [p.key]);
  }
  if (p.action === "reference")
    await tx.run("UPDATE objectives SET reference=? WHERE id=?", [
      z.string().min(20).parse(p.value),
      p.key,
    ]);
  if (p.action !== "list")
    await tx.run("INSERT INTO audit VALUES(?,?,?,?)", [
      randomUUID(),
      id,
      p.action + "/" + p.key,
      new Date().toISOString(),
    ]);
  return {
    ai: aiConfiguration(),
    errors: await tx.rows(
      "SELECT route,category,created FROM app_errors ORDER BY created DESC LIMIT 25",
    ),
    reports: await tx.rows(
      "SELECT id,league,reason FROM reports WHERE status='open' LIMIT 40",
    ),
    jobs: await tx.rows(
      "SELECT * FROM scheduled_jobs ORDER BY finished DESC LIMIT 20",
    ),
    audit: await tx.rows(
      "SELECT action,created FROM audit ORDER BY created DESC LIMIT 40",
    ),
    queue: await tx.rows(
      "SELECT id,body FROM lessons WHERE status='pending' LIMIT 40",
    ),
    usage: await tx.rows(
      "SELECT u.day,u.provider,m.model,COUNT(*) AS attempts,SUM(u.tokens) AS reserved, CASE WHEN COUNT(m.rate_paise_per_million)=COUNT(*) THEN SUM(u.tokens*1.0*m.rate_paise_per_million)/100000000.0 END AS estimated_inr FROM ai_usage u LEFT JOIN ai_meter m ON m.usage_id=u.id GROUP BY u.day,u.provider,m.model ORDER BY u.day DESC LIMIT 30",
    ),
    settings: await tx.rows("SELECT * FROM settings"),
  };
}
