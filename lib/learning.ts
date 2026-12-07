import { dayIST, objectives, reviewDay } from "./curriculum";
import { prerequisiteIds } from "./coach-topics";
import type { Tx } from "./db";

export const lessonLevels = [
  "Foundation",
  "Practice",
  "Mastery",
  "Expert",
] as const;
export type LessonLevel = (typeof lessonLevels)[number];
export type PlacementStart = { objective: string; level: LessonLevel; checked: number };

export function suggestedLevel(placement: unknown, objective: string) {
  if (!Array.isArray(placement)) return undefined;
  const start = placement.find((entry) => entry?.objective === objective);
  return lessonLevels.find((level) => start?.level === level);
}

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

const goalWorlds: Record<string, number[]> = {
  "Manage my allowance": [1, 2, 3],
  "Build a savings habit": [2, 1, 3],
  "Understand markets": [5, 6, 9, 8, 10],
  "Learn business basics": [11, 7],
  "Practise trading": [8, 9, 6, 5],
  "Understand the economy": [10, 2, 4],
};

export function recommendObjective(mastery: Mastery[], completed: string[], goal?: string, placement?: unknown) {
  const skills = new Map(mastery.map((m) => [m.objective, m.score]));
  const done = new Set([
    ...completed,
    ...mastery.filter((m) => m.score >= 3).map((m) => m.objective),
  ]);
  const remaining = objectives.filter((o) => !done.has(o.id));
  const ready = remaining.filter(
    (o) => !prerequisiteIds[o.id] || done.has(prerequisiteIds[o.id]),
  );
  const preferred = goal && Object.hasOwn(goalWorlds, goal) ? goalWorlds[goal] : [];
  const suggested = Array.isArray(placement) ? remaining.find((objective) => {
    const level = suggestedLevel(placement, objective.id);
    return !skills.has(objective.id) && (level === "Mastery" || level === "Expert") &&
      (!preferred.length || preferred.includes(objective.world));
  }) : undefined;
  const focused = preferred
    .map((world) => ready.filter((objective) => objective.world === world))
    .find((world) => world.length);
  const candidates = focused ?? ready;
  // Continue in a subject with some demonstrated knowledge when one is ready.
  const engaged = new Set(
    mastery.filter((m) => m.score >= 1).map((m) => m.objective.split("-")[0]),
  );
  return (
    suggested ??
    candidates.find((o) => (skills.get(o.id) ?? 0) > 0) ??
    candidates.find((o) => engaged.has(String(o.world))) ??
    candidates[0] ??
    ready[0] ?? remaining[0] ??
    objectives.find((item) => item.id === [...mastery].sort((a, b) =>
      a.review.localeCompare(b.review) || a.score - b.score,
    )[0]?.objective) ??
    objectives[0]
  );
}

export function challengeObjective(mastery: Mastery[]) {
  const eligible = mastery.filter((m) => m.score >= 3 && objectives.some((o) => o.id === m.objective));
  const strongest = eligible.reduce((score, item) => Math.max(score, item.score), 0);
  const candidates = eligible.filter((item) => item.score === strongest)
    .sort((a, b) => a.objective.localeCompare(b.objective));
  const day = Math.floor(Date.parse(dayIST()) / 86400000);
  return candidates[day % candidates.length]?.objective ?? null;
}

export async function recordEvidence(
  tx: Tx,
  owner: string,
  objective: string,
  evidence: {
    correct: boolean;
    level: LessonLevel;
    assisted?: boolean;
    repeated?: boolean;
    demonstrated?: boolean;
    date?: Date;
  },
) {
  if (evidence.correct && evidence.assisted)
    await tx.run("INSERT INTO activities VALUES(?,?,?) ON CONFLICT DO NOTHING", [
      owner, dayIST(evidence.date), "guided/" + objective,
    ]);
  if (evidence.correct && evidence.repeated) return;
  const [prior] = await tx.rows<Mastery>(
    "SELECT * FROM mastery WHERE owner=? AND objective=?",
    [owner, objective],
  );
  const date = evidence.date ?? new Date();
  const day = dayIST(date);
  const previous = prior?.score ?? 0;
  const due = prior && prior.review <= day;
  const certification = "expert-eligible/" + objective;
  const [milestone] = previous === 3
    ? await tx.rows<{ day: string }>(
        "SELECT day FROM activities WHERE owner=? AND kind=? ORDER BY day LIMIT 1",
        [owner, certification],
      )
    : [];
  // Legacy Mastery rows lack a trustworthy qualification date. Start their
  // interval when evidence is next recorded, without changing existing scores.
  const qualifies = milestone !== undefined && milestone.day <= day;
  const earlyExpertCheck = Boolean(
    evidence.correct && !evidence.assisted && evidence.level === "Expert" &&
    previous === 3 && !qualifies,
  );
  const cap = Math.min(
    lessonLevels.indexOf(evidence.level) + 1,
    evidence.assisted ? 2 : 4,
    qualifies ? 4 : 3,
  );
  const recall = previous >= 2 && due ? 2 : 1;
  const score = evidence.correct
    ? Math.max(
        previous,
        evidence.demonstrated ? 3 : Math.min(cap, previous + recall),
      )
    : previous;
  const next = reviewDay(evidence.correct ? score : 0, date);
  const strength = evidence.level === "Expert" && !evidence.assisted
    ? 4
    : evidence.demonstrated ? Math.max(3, cap) : cap;
  const keepReview = prior && (
    evidence.correct ? earlyExpertCheck || strength < previous : prior.review < next
  );
  const review = keepReview ? prior.review : next;
  if (evidence.correct && !evidence.assisted && evidence.level !== "Foundation")
    await tx.run("INSERT INTO activities VALUES(?,?,?) ON CONFLICT DO NOTHING", [
      owner, day, (previous < 4 && score === 4 ? "retention/" : "application/") + objective,
    ]);
  if (score === 3 && !milestone)
    await tx.run("INSERT INTO activities VALUES(?,?,?) ON CONFLICT DO NOTHING", [
      owner, reviewDay(3, date), certification,
    ]);
  if (!evidence.correct)
    await tx.run("INSERT INTO activities VALUES(?,?,?) ON CONFLICT DO NOTHING", [
      owner, day, "miss/" + objective,
    ]);
  else if (!evidence.assisted && strength >= previous)
    await tx.run("DELETE FROM activities WHERE owner=? AND kind=?", [
      owner, "miss/" + objective,
    ]);
  await tx.run(
    "INSERT INTO mastery VALUES(?,?,?,?,?) ON CONFLICT(owner,objective) DO UPDATE SET score=excluded.score,attempts=excluded.attempts,review=excluded.review",
    [owner, objective, score, (prior?.attempts ?? 0) + Number(!evidence.repeated), review],
  );
}
