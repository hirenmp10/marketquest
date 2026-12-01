import { randomInt, randomUUID } from "node:crypto";
import { DomainError, type Tx } from "./db";
import { dayIST, objectives, worlds } from "./curriculum";
import { createLesson } from "./lessons";

type Question = {
  objective: string;
  prompt: string;
  choices: string[];
  correct: number;
  reason: string;
};
type AssessmentRow = {
  id: string;
  questions: string;
  result: string | null;
  world: number;
};
export async function startAssessment(tx: Tx, owner: string, world: number) {
  const topics = objectives.filter((o) => o.world === world);
  const done = new Set(
    (
      await tx.rows<{ event: string }>("SELECT event FROM xp WHERE owner=?", [
        owner,
      ])
    ).map((r) => r.event),
  );
  if (!topics.length || !topics.every((t) => done.has("lesson/" + t.id)))
    throw new DomainError(
      "Complete this world’s lessons to begin its mastery assessment",
    );
  let [row] = await tx.rows<AssessmentRow>(
    "SELECT * FROM assessments WHERE owner=? AND world=? AND result IS NULL",
    [owner, world],
  );
  if (!row) {
    const questions = topics.map((t) => {
      const l = createLesson(t.id, randomInt(120), 2);
      return {
        objective: t.id,
        prompt: l.scenario,
        choices: l.choices,
        correct: l.correct,
        reason: l.reason,
      };
    });
    row = {
      id: randomUUID(),
      questions: JSON.stringify(questions),
      world,
      result: null,
    };
    await tx.run(
      "INSERT INTO assessments(id,owner,world,questions,created) VALUES(?,?,?,?,?)",
      [row.id, owner, world, row.questions, dayIST()],
    );
  }
  const qs = JSON.parse(row.questions) as Question[];
  return {
    id: row.id,
    questions: qs.map((q) => ({ prompt: q.prompt, choices: q.choices })),
  };
}
export async function gradeAssessment(
  tx: Tx,
  owner: string,
  id: string,
  picks: number[],
) {
  const [row] = await tx.rows<AssessmentRow>(
    "SELECT * FROM assessments WHERE id=? AND owner=?",
    [id, owner],
  );
  if (!row) throw new DomainError("Assessment unavailable", 404);
  if (row.result) return JSON.parse(row.result) as AssessmentResult;
  const qs = JSON.parse(row.questions) as Question[];
  if (qs.length !== picks.length) throw new DomainError("Answer each question");
  const missed = qs.filter((q, i) => q.correct !== picks[i]);
  const score = qs.length - missed.length,
    passed = score >= Math.ceil(qs.length * 0.8);
  const result: AssessmentResult = {
    score,
    total: qs.length,
    passed,
    rewards: 0,
    review: missed.map((q) => ({
      topic: objectives.find((o) => o.id === q.objective)!.title,
      reason: q.reason,
    })),
  };
  if (passed) {
    const event = "world/" + row.world;
    const [prior] = await tx.rows(
      "SELECT event FROM xp WHERE owner=? AND event=?",
      [owner, event],
    );
    if (!prior) {
      const [setting] = await tx.rows<{ value: string }>(
        "SELECT value FROM settings WHERE key='mastery_xp'",
      );
      result.rewards = Number(setting.value);
      await tx.run("INSERT INTO xp VALUES(?,?,?,?)", [
        owner,
        event,
        result.rewards,
        dayIST(),
      ]);
      await tx.run(
        "INSERT INTO notices VALUES(?,?,?,?) ON CONFLICT DO NOTHING",
        [
          owner,
          event,
          dayIST(),
          worlds[row.world - 1].name + " mastery badge earned.",
        ],
      );
    }
  }
  await tx.run("UPDATE assessments SET result=? WHERE id=?", [
    JSON.stringify(result),
    id,
  ]);
  return result;
}
export type AssessmentResult = {
  score: number;
  total: number;
  passed: boolean;
  rewards: number;
  review: { topic: string; reason: string }[];
};
