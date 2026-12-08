import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { DomainError, type Tx } from "./db";
import { dayIST, worlds } from "./curriculum";
import { createLesson } from "./lessons";
function weekStart() {
  const d = new Date(dayIST() + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}
function weeklyQuiz(league: string, week: string) {
  const seed = createHash("sha256")
    .update(league + week)
    .digest()
    .readUInt16BE();
  return createLesson(1 + (seed % worlds.length) + "-1", seed, 1);
}
export async function challenge(tx: Tx, league: string, owner: string, visible: string[]) {
  const memberList = (visible.length ? visible : [owner]).map(() => "?").join(",");
  const week = weekStart(),
    l = weeklyQuiz(league, week);
  const [score] = await tx.rows<{ total: number; correct: number; paired: number }>(
    "SELECT COUNT(*) AS total,COALESCE(SUM(q.correct),0) AS correct,COUNT(b.owner) AS paired FROM group_quizzes q LEFT JOIN group_budgets b ON b.league=q.league AND b.week=q.week AND b.owner=q.owner WHERE q.league=? AND q.week=? AND q.owner IN (" + memberList + ")",
    [league, week, ...(visible.length ? visible : [owner])],
  );
  const [mine] = await tx.rows<{ correct: number }>(
    "SELECT correct FROM group_quizzes WHERE league=? AND week=? AND owner=?",
    [league, week, owner],
  );
  const [budget] = await tx.rows<{
    n: number;
    essentials: number;
    savings: number;
    optional: number;
  }>(
    "SELECT COUNT(*) AS n,AVG(essentials) AS essentials,AVG(savings) AS savings,AVG(optional) AS optional FROM group_budgets WHERE league=? AND week=? AND owner IN (" + memberList + ")",
    [league, week, ...(visible.length ? visible : [owner])],
  );
  return {
    week,
    question: l.scenario,
    choices: l.choices,
    reason: mine ? l.reason : null,
    total: Number(score.total),
    correct: Number(score.correct),
    paired: Number(score.paired),
    mine: mine ? !!mine.correct : null,
    budget: {
      n: Number(budget.n),
      essentials: Math.round(budget.essentials || 0),
      savings: Math.round(budget.savings || 0),
      optional: Math.round(budget.optional || 0),
    },
  };
}
export const groupTask = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("quiz"),
    league: z.uuid(),
    choice: z.number().int().min(0).max(2),
  }),
  z.object({
    kind: z.literal("budget"),
    league: z.uuid(),
    essentials: z.number().int().min(0).max(5000),
    savings: z.number().int().min(0).max(5000),
    optional: z.number().int().min(0).max(5000),
  }),
  z.object({
    kind: z.literal("report"),
    league: z.uuid(),
    reason: z.string().trim().min(5).max(500),
  }),
]);
export async function contribute(tx: Tx, id: string, raw: unknown) {
  const p = groupTask.parse(raw);
  const [membership] = await tx.rows(
    "SELECT league FROM members WHERE league=? AND owner=? AND league NOT IN (SELECT league FROM suspended_leagues)",
    [p.league, id],
  );
  if (!membership)
    throw new DomainError("Private league membership required", 403);
  const week = weekStart();
  if (p.kind === "quiz") {
    const l = weeklyQuiz(p.league, week);
    await tx.run(
      "INSERT INTO group_quizzes VALUES(?,?,?,?) ON CONFLICT DO NOTHING",
      [p.league, week, id, Number(p.choice === l.correct)],
    );
  }
  if (p.kind === "budget") {
    if (p.essentials + p.savings + p.optional !== 5000)
      throw new DomainError("Allocate exactly ₹5,000");
    await tx.run(
      "INSERT INTO group_budgets VALUES(?,?,?,?,?,?) ON CONFLICT(league,week,owner) DO UPDATE SET essentials=excluded.essentials,savings=excluded.savings,optional=excluded.optional",
      [p.league, week, id, p.essentials, p.savings, p.optional],
    );
  }
  if (p.kind === "report")
    await tx.run("INSERT INTO reports VALUES(?,?,?,?,'open',?)", [
      randomUUID(),
      id,
      p.league,
      p.reason,
      new Date().toISOString(),
    ]);
}
