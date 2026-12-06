import { dayIST, objectives, reviewDay } from "./curriculum";
import type { Tx } from "./db";

export const lessonLevels = [
  "Foundation",
  "Practice",
  "Mastery",
  "Expert",
] as const;
export type LessonLevel = (typeof lessonLevels)[number];

export type Mastery = {
  objective: string;
  score: number;
  attempts: number;
  review: string;
};

export const levelForScore = (score: number) =>
  score >= 4
    ? "Expert"
    : score >= 2
      ? "Mastery"
      : score >= 1
        ? "Practice"
        : "Foundation";

export function recommendObjective(mastery: Mastery[], completed: string[]) {
  const skills = new Map(mastery.map((m) => [m.objective, m.score]));
  const done = new Set([
    ...completed,
    ...mastery.filter((m) => m.score >= 3).map((m) => m.objective),
  ]);
  const remaining = objectives.filter((o) => !done.has(o.id));
  const candidates = remaining.filter(
    (o) => !o.index || done.has(o.world + "-" + o.index),
  );
  // Continue in a subject with some demonstrated knowledge when one is ready.
  const engaged = new Set(
    mastery.filter((m) => m.score >= 1).map((m) => m.objective.split("-")[0]),
  );
  return (
    remaining.find((o) => (skills.get(o.id) ?? 0) > 0) ??
    candidates.find((o) => engaged.has(String(o.world))) ??
    candidates[0] ??
    objectives.at(-1)!
  );
}

export function challengeObjective(mastery: Mastery[]) {
  return (
    mastery
      .filter(
        (m) => m.score >= 3 && objectives.some((o) => o.id === m.objective),
      )
      .sort((a, b) => b.score - a.score || b.attempts - a.attempts)[0]
      ?.objective ?? null
  );
}

export async function recordEvidence(
  tx: Tx,
  owner: string,
  objective: string,
  evidence: {
    correct: boolean;
    level: LessonLevel;
    assisted?: boolean;
    demonstrated?: boolean;
    date?: Date;
  },
) {
  const [prior] = await tx.rows<Mastery>(
    "SELECT * FROM mastery WHERE owner=? AND objective=?",
    [owner, objective],
  );
  const date = evidence.date ?? new Date();
  const previous = prior?.score ?? 0;
  const cap = Math.min(
    lessonLevels.indexOf(evidence.level) + 1,
    evidence.assisted ? 2 : 4,
  );
  const recall = prior && previous >= 2 && prior.review <= dayIST(date) ? 2 : 1;
  const score = evidence.correct
    ? Math.max(
        previous,
        evidence.demonstrated ? 3 : Math.min(cap, previous + recall),
      )
    : previous;
  const next = reviewDay(evidence.correct ? score : 0, date);
  const strength = evidence.demonstrated ? Math.max(3, cap) : cap;
  const keepReview = prior && (
    evidence.correct ? strength < previous : prior.review < next
  );
  const review = keepReview ? prior.review : next;
  await tx.run(
    "INSERT INTO mastery VALUES(?,?,?,?,?) ON CONFLICT(owner,objective) DO UPDATE SET score=excluded.score,attempts=excluded.attempts,review=excluded.review",
    [owner, objective, score, (prior?.attempts ?? 0) + 1, review],
  );
}
