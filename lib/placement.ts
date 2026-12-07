import { randomInt, randomUUID } from "node:crypto";
import { z } from "zod";
import { dayIST, objectives } from "./curriculum";
import { DomainError, type Tx } from "./db";
import type { LessonLevel, PlacementStart } from "./learning";
import { createLesson } from "./lessons";

const diagnosticWorld = -1;
const diagnosticLevels = ["Practice", "Mastery", "Expert", "Expert"] as const;
export const placementTopics = z.array(z.string().regex(/^\d{1,2}-[1-6]$/)).max(3);
export const placementAnswer = z.object({
  id: z.uuid(),
  turn: z.number().int().min(0).max(11),
  choice: z.number().int().min(-1).max(2),
});

type Run = {
  topics: string[];
  topicIndex: number;
  stage: number;
  turn: number;
  variant: number;
  starts: PlacementStart[];
};
type Row = { id: string; questions: string };
export type PlacementView = {
  id: string;
  turn: number;
  subject: number;
  subjectCount: number;
  starts: PlacementStart[];
  question: { title: string; level: LessonLevel; prompt: string; choices: string[] } | null;
};

function getQuestion(run: Run) {
  const objective = run.topics[run.topicIndex];
  if (!objective) return null;
  const difficulty = diagnosticLevels[run.stage];
  const body = createLesson(objective, run.variant + Number(run.stage === 3), run.stage < 2 ? run.stage + 1 : 4);
  return { body, difficulty };
}

function view(id: string, run: Run): PlacementView {
  const item = getQuestion(run);
  return {
    id,
    turn: run.turn,
    subject: Math.min(run.topicIndex + 1, run.topics.length),
    subjectCount: run.topics.length,
    starts: run.starts,
    question: item ? {
      title: item.body.title,
      level: item.difficulty,
      prompt: item.body.scenario,
      choices: item.body.choices,
    } : null,
  };
}

export async function startPlacement(tx: Tx, owner: string, choices: string[]) {
  const [active] = await tx.rows<Row>(
    "SELECT id,questions FROM assessments WHERE owner=? AND world=? AND result IS NULL ORDER BY created DESC,id LIMIT 1",
    [owner, diagnosticWorld],
  );
  if (active) return view(active.id, JSON.parse(active.questions));
  const topics = [...new Set(choices)];
  if (!topics.length) return null;
  if (topics.some((id) => !objectives.some((topic) => topic.id === id)))
    throw new DomainError("Choose a topic from the Academy.");
  const id = randomUUID();
  const run: Run = { topics, topicIndex: 0, stage: 0, turn: 0, variant: randomInt(5000) * 2, starts: [] };
  await tx.run("INSERT INTO worlds(id,title) VALUES(?,'Topic placement') ON CONFLICT DO NOTHING", [diagnosticWorld]);
  await tx.run("INSERT INTO assessments(id,owner,world,questions,created) VALUES(?,?,?,?,?)", [
    id, owner, diagnosticWorld, JSON.stringify(run), dayIST(),
  ]);
  return view(id, run);
}

export async function answerPlacement(tx: Tx, owner: string, data: z.infer<typeof placementAnswer>) {
  const [row] = await tx.rows<Row>(
    "SELECT id,questions FROM assessments WHERE owner=? AND id=? AND world=?",
    [owner, data.id, diagnosticWorld],
  );
  if (!row) throw new DomainError("Placement session is unavailable.", 404);
  const run: Run = JSON.parse(row.questions);
  const current = getQuestion(run);
  if (!current || run.turn !== data.turn) return view(row.id, run);

  const correct = current.body.correct === data.choice;
  if (correct && run.stage < diagnosticLevels.length - 1) {
    run.stage++;
  } else {
    const level = correct ? "Expert" : (["Foundation", "Practice", "Mastery", "Mastery"] as const)[run.stage];
    run.starts.push({
      objective: run.topics[run.topicIndex],
      level,
      checked: run.stage + Number(data.choice >= 0),
    });
    run.topicIndex++;
    run.stage = 0;
  }
  run.turn++;
  const completed = run.topicIndex === run.topics.length;
  await tx.run("UPDATE assessments SET questions=?,result=? WHERE id=? AND owner=?", [
    JSON.stringify(run), completed ? JSON.stringify(run.starts) : null, row.id, owner,
  ]);
  if (completed) {
    const [profile] = await tx.rows<{ preferences: string }>(
      "SELECT preferences FROM profiles WHERE id=?", [owner],
    );
    const prefs = JSON.parse(profile.preferences);
    const starts = new Map<string, PlacementStart>(
      (Array.isArray(prefs.placement) ? prefs.placement : []).map((entry: PlacementStart) => [entry.objective, entry]),
    );
    for (const start of run.starts) starts.set(start.objective, start);
    await tx.run("UPDATE profiles SET preferences=? WHERE id=?", [
      JSON.stringify({ ...prefs, placement: [...starts.values()] }), owner,
    ]);
  }
  return view(row.id, run);
}
