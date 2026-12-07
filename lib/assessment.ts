import { randomInt, randomUUID } from "node:crypto";
import { DomainError, type Tx } from "./db";
import { dayIST, objectives, worlds } from "./curriculum";
import { createLesson } from "./lessons";
import { recordEvidence, type LessonLevel } from "./learning";
import { claimExercise } from "./exercise-evidence";

const placementTopics = ["1-3", "2-1", "3-3", "2-3", "5-5", "7-1", "10-1"];

type Question = {
  objective: string;
  prompt: string;
  choices: string[];
  correct: number;
  reason: string;
  level?: LessonLevel;
};
type AssessmentRow = {
  id: string;
  questions: string;
  result: string | null;
  world: number;
};
export async function startAssessment(tx: Tx, owner: string, world: number) {
  const topics = world === 0 ? placementTopics : objectives.filter((o) => o.world === world).map((o) => o.id);
  if (!topics.length) throw new DomainError("Unknown learning world");
  let [row] = await tx.rows<AssessmentRow>(
    "SELECT * FROM assessments WHERE owner=? AND world=? AND result IS NULL",
    [owner, world],
  );
  if (!row) {
    if (world === 0) await tx.run(
      "INSERT INTO worlds(id,title) VALUES(0,'Knowledge placement') ON CONFLICT DO NOTHING",
    );
    const questions = topics.flatMap((topic) => (world === 0 ? [1] : [2, 4]).map((score) => {
      const l = createLesson(topic, randomInt(10000), score);
      return {
        objective: topic,
        prompt: l.scenario,
        choices: l.choices,
        correct: l.correct,
        reason: l.reason,
        level: l.difficulty,
      };
    }));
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
    "SELECT * FROM assessments WHERE id=? AND owner=? AND world>=0",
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
  const byTopic = new Map<string, { level: LessonLevel; correct: boolean; fresh: boolean }[]>();
  for (const [i, q] of qs.entries()) {
    const results = byTopic.get(q.objective) ?? [];
    const fresh = await claimExercise(tx, owner, q.objective, q.prompt, q.choices);
    results.push({ level: q.level ?? "Foundation", correct: q.correct === picks[i], fresh });
    byTopic.set(q.objective, results);
  }
  for (const [topic, results] of byTopic) {
    const correct = results.filter((item) => item.correct);
    const independent = correct.filter((item) => item.fresh);
    if (independent.length) await recordEvidence(tx, owner, topic, {
      correct: true,
      // Placement establishes a starting point. World tests can establish Mastery,
      // while Expert requires a separate, unassisted Expert exercise.
      level: row.world === 0 ? "Foundation" : independent.at(-1)!.level === "Expert"
        ? "Mastery"
        : independent.at(-1)!.level,
      demonstrated: results.length >= 2 && independent.length === results.length,
    });
    if (correct.length < results.length) await recordEvidence(tx, owner, topic, {
      correct: false, level: "Foundation",
      repeated: !results.some((item) => !item.correct && item.fresh),
    });
  }
  if (passed && row.world !== 0) {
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
