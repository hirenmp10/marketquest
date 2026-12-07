import { beforeAll, expect, it, vi } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { transaction } from "../lib/db";
import { identify } from "../lib/identity";
import {
  challengeObjective,
  recommendObjective,
  recordEvidence,
} from "../lib/learning";
import { answer, assign, createLesson, lessonHint, seed } from "../lib/lessons";
import { objectives } from "../lib/curriculum";
import { gradeAssessment, startAssessment } from "../lib/assessment";
import { gradeDaily, prepareDaily } from "../lib/daily";

beforeAll(async () => {
  process.env.APP_MODE = "local";
  process.env.MQ_DATA_DIR = mkdtempSync(join(tmpdir(), "mq-adaptive-"));
  process.env.AI_PAID_CALLS_ENABLED = "false";
  process.env.AI_GEMINI_FREE_TIER_ENABLED = "false";
  await transaction(seed);
});

const learner = () =>
  transaction(async (tx) => (await identify(tx, null, undefined, true)).id);
const objectiveMastery = (owner: string, objective: string) =>
  transaction(
    async (tx) =>
      (
        await tx.rows<{ score: number; attempts: number; review: string }>(
          "SELECT score,attempts,review FROM mastery WHERE owner=? AND objective=?",
          [owner, objective],
        )
      )[0],
  );

it("validates all generated Academy levels and checks a weighted fictional portfolio calculation", () => {
  for (const topic of objectives)
    for (const variant of [0, 1, 2, 3, 14, 110]) {
      for (const score of [0, 1, 2, 4]) {
        const material = createLesson(topic.id, variant, score);
        expect(new Set(material.choices).size).toBe(3);
        expect(material.choices[material.correct]).toBeDefined();
      }
    }
  const exercise = createLesson("5-5", 0, 4);
  expect(exercise.difficulty).toBe("Expert");
  expect(exercise.choices[exercise.correct]).toBe("3620");
  expect(
    createLesson("5-5", 1, 4, undefined, "Household and business").application,
  ).toContain("small business");
});

it("keeps placement optional and records evidence per topic without creating lesson awards", async () => {
  const owner = await learner();
  expect(recommendObjective([], []).id).toBe("1-1");
  const exam = await transaction((tx) => startAssessment(tx, owner, 0));
  expect(exam.questions).toHaveLength(7);
  const [saved] = await transaction((tx) =>
    tx.rows<{ questions: string }>(
      "SELECT questions FROM assessments WHERE id=?",
      [exam.id],
    ),
  );
  const right = JSON.parse(saved.questions) as {
    correct: number;
    objective: string;
  }[];
  const result = await transaction((tx) =>
    gradeAssessment(
      tx,
      owner,
      exam.id,
      right.map((q) =>
        q.objective === "7-1" ? q.correct : (q.correct + 1) % 3,
      ),
    ),
  );
  expect(result.score).toBe(1);
  expect(result.rewards).toBe(0);
  expect(await objectiveMastery(owner, "7-1")).toMatchObject({ score: 1 });
  expect(await objectiveMastery(owner, "5-5")).toMatchObject({ score: 0 });
  const mastery = await transaction((tx) =>
    tx.rows<Parameters<typeof recommendObjective>[0][number]>(
      "SELECT objective,score,attempts,review FROM mastery WHERE owner=?",
      [owner],
    ),
  );
  expect(recommendObjective(mastery, []).id).toBe("7-1");
  expect(challengeObjective(mastery)).toBeNull();
  expect(
    await transaction((tx) =>
      tx.rows("SELECT event FROM xp WHERE owner=?", [owner]),
    ),
  ).toEqual([]);
});

it("prioritizes ready topics in an explicitly selected learning goal", () => {
  const placement = [{ objective: "10-1", score: 1, attempts: 1, review: "2026-12-12" }];
  expect(recommendObjective(placement, [], "Manage my allowance").id).toBe("1-1");
  expect(recommendObjective(placement, [], "Build a savings habit").id).toBe("2-1");
  expect(recommendObjective(placement, [], "Understand markets").id).toBe("5-1");
  expect(recommendObjective(placement, [], "Learn business basics").id).toBe("11-1");
  expect(recommendObjective(placement, []).id).toBe("10-1");
});

it("keeps demonstrated mastery after mistakes and hints, while using delayed recall", async () => {
  const owner = await learner();
  const day = new Date("2026-12-05T10:00:00Z");
  await transaction((tx) =>
    recordEvidence(tx, owner, "5-5", {
      correct: true,
      level: "Mastery",
      demonstrated: true,
      date: day,
    }),
  );
  await transaction((tx) =>
    recordEvidence(tx, owner, "5-5", {
      correct: false,
      level: "Expert",
      date: day,
    }),
  );
  expect(await objectiveMastery(owner, "5-5")).toEqual({
    score: 3,
    review: "2026-12-06",
    attempts: 2,
  });
  const lesson = await transaction((tx) =>
    assign(tx, owner, "5-5", { level: "Expert" }),
  );
  const [saved] = await transaction((tx) =>
    tx.rows<{ body: string }>("SELECT body FROM lessons WHERE id=?", [
      lesson.id,
    ]),
  );
  await transaction((tx) => lessonHint(tx, owner, lesson.id));
  await transaction((tx) =>
    answer(tx, owner, lesson.id, JSON.parse(saved.body).correct),
  );
  expect(await objectiveMastery(owner, "5-5")).toMatchObject({
    score: 3,
    attempts: 3,
  });
  await transaction((tx) =>
    recordEvidence(tx, owner, "5-5", {
      correct: true,
      level: "Expert",
      date: new Date("2027-01-10T12:00:00Z"),
    }),
  );
  expect((await objectiveMastery(owner, "5-5")).score).toBe(4);
});

it("rebuilds unopened daily plans after mastery changes and preserves opened sessions without AI", async () => {
  const day = new Date("2026-12-10T13:00:00Z");
  const [advanced, beginner] = await Promise.all([learner(), learner()]);
  const transport = vi.fn();
  vi.stubGlobal("fetch", transport);
  try {
    const before = await prepareDaily(advanced, day, false);
    expect(before.objective).toBe("1-1");
    await transaction((tx) =>
      recordEvidence(tx, advanced, "5-5", {
        correct: true,
        level: "Expert",
        demonstrated: true,
        date: day,
      }),
    );
    const revised = await prepareDaily(advanced, day);
    const baseline = await prepareDaily(beginner, day);
    expect(revised.optionalChallenge).toBe("5-5");
    expect(revised.objective).toBe("5-1");
    expect(revised.questions.map((q) => q.level)).toContain("Mastery");
    expect(baseline.optionalChallenge).toBeUndefined();
    expect(baseline.objective).toBe("1-1");
    await transaction((tx) =>
      recordEvidence(tx, advanced, "5-5", {
        correct: true,
        level: "Expert",
        date: day,
      }),
    );
    expect(await prepareDaily(advanced, day)).toEqual(revised);
    const [saved] = await transaction((tx) =>
      tx.rows<{ plan: string }>(
        "SELECT plan FROM daily_sessions WHERE owner=? AND day=?",
        [advanced, revised.day],
      ),
    );
    const picks = JSON.parse(saved.plan).questions.map(
      (q: { correct: number }) => q.correct,
    );
    const grade = () =>
      transaction((tx) => gradeDaily(tx, advanced, revised.day, picks));
    const first = await grade();
    const achieved = await objectiveMastery(advanced, "5-5");
    expect(await grade()).toEqual(first);
    expect(await objectiveMastery(advanced, "5-5")).toEqual(achieved);
    expect(transport).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});

it("awards no XP for perfect placement retakes or concurrent submissions", async () => {
  const owner = await learner();
  await transaction((tx) =>
    tx.run("INSERT INTO xp VALUES(?,?,?,?)", [
      owner,
      "lesson/1-1",
      40,
      "2026-12-04",
    ]),
  );
  for (let attempt = 0; attempt < 3; attempt++) {
    const exam = await transaction((tx) => startAssessment(tx, owner, 0));
    const [stored] = await transaction((tx) =>
      tx.rows<{ questions: string }>(
        "SELECT questions FROM assessments WHERE id=?",
        [exam.id],
      ),
    );
    const picks = JSON.parse(stored.questions).map(
      ({ correct }: { correct: number }) => correct,
    );
    const grade = () =>
      transaction((tx) => gradeAssessment(tx, owner, exam.id, picks));
    const grades = await Promise.all([grade(), grade(), grade()]);
    expect(
      grades.every((grade) => grade.score === 7 && grade.rewards === 0),
    ).toBe(true);
  }
  expect(
    await transaction((tx) =>
      tx.rows("SELECT event,amount FROM xp WHERE owner=?", [owner]),
    ),
  ).toEqual([{ event: "lesson/1-1", amount: 40 }]);
  expect((await objectiveMastery(owner, "1-3")).score).toBe(1);
});

it("advances mastery over several weeks and schedules earned review intervals", async () => {
  const owner = await learner();
  const evidence = (
    day: string,
    level: Parameters<typeof recordEvidence>[3]["level"],
    correct = true,
    assisted = false,
  ) =>
    transaction((tx) =>
      recordEvidence(tx, owner, "5-5", {
        correct,
        level,
        assisted,
        date: new Date(day + "T12:00:00Z"),
      }),
    );
  await evidence("2026-12-01", "Foundation");
  expect(await objectiveMastery(owner, "5-5")).toMatchObject({
    score: 1,
    review: "2026-12-03",
  });
  await evidence("2026-12-03", "Practice");
  expect(await objectiveMastery(owner, "5-5")).toMatchObject({
    score: 2,
    review: "2026-12-07",
  });
  await evidence("2026-12-07", "Mastery");
  expect(await objectiveMastery(owner, "5-5")).toMatchObject({
    score: 3,
    review: "2026-12-15",
  });
  await evidence("2026-12-07", "Expert", false);
  expect(await objectiveMastery(owner, "5-5")).toMatchObject({
    score: 3,
    review: "2026-12-08",
  });
  for (let question = 0; question < 5; question++) {
    await evidence("2026-12-08", "Expert", question % 2 === 0);
  }
  expect(await objectiveMastery(owner, "5-5")).toMatchObject({
    score: 3,
    review: "2026-12-08",
  });
  await evidence("2026-12-15", "Expert");
  expect(await objectiveMastery(owner, "5-5")).toMatchObject({
    score: 4,
    review: "2026-12-31",
  });
  await evidence("2026-12-20", "Expert", false);
  await evidence("2026-12-20", "Expert", true, true);
  expect(await objectiveMastery(owner, "5-5")).toMatchObject({
    score: 4,
    review: "2026-12-21",
  });
  const due = await prepareDaily(owner, new Date("2026-12-21T12:00:00Z"));
  expect(due.review).toBe("5-5");
  expect(due.revisionReason).toContain("missed recently");
  await evidence("2027-01-06", "Expert");
  expect(await objectiveMastery(owner, "5-5")).toMatchObject({
    score: 4,
    review: "2027-01-22",
  });
});

it("removes obsolete daily mistake guidance after an independent Academy correction", async () => {
  const owner = await learner();
  try {
    vi.setSystemTime(new Date("2026-12-05T11:00:00Z"));
    await transaction((tx) => tx.run(
      "INSERT INTO mastery VALUES(?,?,?,?,?)", [owner, "2-4", 4, 4, "2026-12-04"],
    ));
    const first = await prepareDaily(owner);
    const [saved] = await transaction((tx) => tx.rows<{ plan: string }>(
      "SELECT plan FROM daily_sessions WHERE owner=? AND day=?", [owner, first.day],
    ));
    const questions = JSON.parse(saved.plan).questions as { objective?: string; correct: number }[];
    expect(questions.some((question) => question.objective === "2-4")).toBe(true);
    await transaction((tx) => gradeDaily(tx, owner, first.day, questions.map((question) =>
      question.objective === "2-4" ? (question.correct + 1) % 3 : question.correct,
    )));
    vi.setSystemTime(new Date("2026-12-06T11:00:00Z"));
    const prepared = await prepareDaily(owner, new Date(), false);
    expect(prepared.revisionReason).toContain("missed recently");
    const correction = await transaction((tx) => assign(tx, owner, "2-4", { level: "Expert", fresh: true }));
    const [lesson] = await transaction((tx) => tx.rows<{ body: string }>(
      "SELECT body FROM lessons WHERE id=?", [correction.id],
    ));
    await transaction((tx) => answer(tx, owner, correction.id, JSON.parse(lesson.body).correct));
    expect((await prepareDaily(owner)).revisionReason).not.toContain("missed recently");
    expect((await objectiveMastery(owner, "2-4")).score).toBe(4);
  } finally {
    vi.useRealTimers();
  }
});

it("keeps multi-day guesses and memorized answers below early Expert certification", async () => {
  const owner = await learner();
  try {
    vi.setSystemTime(new Date("2026-12-01T11:00:00Z"));
    await transaction((tx) => recordEvidence(tx, owner, "2-4", {
      correct: true, demonstrated: true, level: "Mastery",
    }));
    let previous: string | undefined;
    let recalled: string | undefined;
    let correct = 0;
    for (let day = 1; day <= 8; day++) {
      vi.setSystemTime(new Date(Date.UTC(2026, 11, day, 11)));
      for (let attempt = 0; attempt < 3; attempt++) {
        const result = await transaction((tx) => assign(tx, owner, "2-4", {
          level: "Expert", fresh: true, previous,
        }));
        const [saved] = await transaction((tx) => tx.rows<{ body: string }>(
          "SELECT body FROM lessons WHERE id=?", [result.id],
        ));
        const key = JSON.parse(saved.body).correct as number;
        recalled = result.id;
        correct += Number((await transaction((tx) => answer(
          tx, owner, result.id, attempt === 0 ? (key + 1) % 3 : 0, false,
        ))).ok);
        previous = result.id;
      }
      expect((await objectiveMastery(owner, "2-4")).score).toBe(3);
    }
    expect(correct).toBeGreaterThan(0);
    vi.setSystemTime(new Date("2026-12-09T11:00:00Z"));
    if (!recalled) throw new Error("Missing previous exercise");
    const savedId = recalled;
    const [memory] = await transaction((tx) => tx.rows<{ body: string }>(
      "SELECT body FROM lessons WHERE id=?", [savedId],
    ));
    await transaction((tx) => answer(tx, owner, savedId, JSON.parse(memory.body).correct, false));
    expect((await objectiveMastery(owner, "2-4")).score).toBe(3);
    const [eligibility] = await transaction((tx) => tx.rows<{ day: string }>(
      "SELECT day FROM activities WHERE owner=? AND kind='expert-eligible/2-4'", [owner],
    ));
    expect(eligibility.day).toBe("2026-12-09");
  } finally {
    vi.useRealTimers();
  }
});

it("varies offline practical exercises and fictional companies across four weeks", async () => {
  const owner = await learner();
  const recent: { prompt: string; company: string }[] = [];
  let assessments = 0;
  for (let i = 0; i < 28; i++) {
    const plan = await prepareDaily(
      owner,
      new Date(Date.UTC(2026, 11, 1 + i, 12)),
    );
    const prompt = plan.questions[0].prompt;
    expect(
      recent.some(
        (prior) => prior.prompt === prompt || prior.company === plan.company,
      ),
    ).toBe(false);
    expect(plan.questions[0].choices).toHaveLength(3);
    expect(plan.source).toBe("Offline curriculum studio");
    if (plan.weekly) assessments++;
    recent.push({ prompt, company: plan.company });
    if (recent.length > 3) recent.shift();
  }
  expect(assessments).toBe(4);
});
