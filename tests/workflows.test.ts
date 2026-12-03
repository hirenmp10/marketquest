import { beforeAll, expect, it } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { identify } from "../lib/identity";
import { transaction } from "../lib/db";
import { dayIST, objectives } from "../lib/curriculum";
import { seed } from "../lib/lessons";
import { startAssessment, gradeAssessment } from "../lib/assessment";
import { groupAction, leagues } from "../lib/social";
import { contribute } from "../lib/challenges";
import { reminderWindow, runSchedule } from "../lib/notifications";
import { marketRules } from "../lib/trading";
import { historicalReplay } from "../lib/providers";
import { companies, synthetic } from "../lib/market";

let learner: string, friend: string, outsider: string;
beforeAll(async () => {
  process.env.APP_MODE = "local";
  process.env.MQ_DATA_DIR = mkdtempSync(join(tmpdir(), "mq-workflow-"));
  await transaction(async (tx) => {
    await seed(tx);
    [learner, friend, outsider] = await Promise.all(
      [1, 2, 3].map(async () => (await identify(tx, null, undefined, true)).id),
    );
    await tx.run("UPDATE profiles SET adult=1,share=1");
  });
});
it("limits assessments to completed worlds and grants the mastery reward once", async () => {
  await expect(
    transaction((tx) => startAssessment(tx, learner, 1)),
  ).rejects.toThrow("Complete");
  await transaction(async (tx) => {
    for (const o of objectives.filter((o) => o.world === 1))
      await tx.run("INSERT INTO xp VALUES(?,?,?,?)", [
        learner,
        "lesson/" + o.id,
        40,
        dayIST(),
      ]);
  });
  const a = await transaction((tx) => startAssessment(tx, learner, 1));
  expect(a.questions).toHaveLength(6);
  expect(a.questions[0]).not.toHaveProperty("correct");
  expect((await transaction((tx) => startAssessment(tx, learner, 1))).id).toBe(
    a.id,
  );
  const [privateExam] = await transaction((tx) =>
    tx.rows<{ questions: string }>(
      "SELECT questions FROM assessments WHERE id=?",
      [a.id],
    ),
  );
  const right = JSON.parse(privateExam.questions).map(
    (q: { correct: number }) => q.correct,
  );
  await expect(
    transaction((tx) => gradeAssessment(tx, outsider, a.id, right)),
  ).rejects.toThrow("unavailable");
  const failed = await transaction((tx) =>
    gradeAssessment(
      tx,
      learner,
      a.id,
      right.map((i: number) => (i + 1) % 3),
    ),
  );
  expect(failed.score).toBe(0);
  expect(failed.review.length).toBe(6);
  const second = await transaction((tx) => startAssessment(tx, learner, 1));
  const [r] = await transaction((tx) =>
    tx.rows<{ questions: string }>(
      "SELECT questions FROM assessments WHERE id=?",
      [second.id],
    ),
  );
  const regraded = JSON.parse(r.questions).map(
    (q: { correct: number }) => q.correct,
  );
  expect(
    (
      await transaction((tx) =>
        gradeAssessment(tx, learner, second.id, regraded),
      )
    ).rewards,
  ).toBe(80);
  await transaction((tx) => gradeAssessment(tx, learner, second.id, regraded));
  const rows = await transaction((tx) =>
    tx.rows("SELECT amount FROM xp WHERE owner=? AND event='world/1'", [
      learner,
    ]),
  );
  expect(rows).toHaveLength(1);
});
it("limits collaborative tasks to group members, one quiz per week and a balanced hypothetical budget", async () => {
  await transaction((tx) => groupAction(tx, learner, "create", "Campus lab"));
  const [g] = await transaction((tx) => leagues(tx, learner));
  await transaction((tx) => groupAction(tx, friend, "join", g.invite!));
  const quiz = { kind: "quiz", league: g.id, choice: 0 };
  await expect(
    transaction((tx) => contribute(tx, outsider, quiz)),
  ).rejects.toThrow("membership");
  await transaction((tx) => contribute(tx, friend, quiz));
  await transaction((tx) => contribute(tx, friend, { ...quiz, choice: 1 }));
  const budget = {
    kind: "budget",
    league: g.id,
    essentials: 2500,
    savings: 2000,
    optional: 500,
  };
  await expect(
    transaction((tx) => contribute(tx, friend, { ...budget, savings: 1 })),
  ).rejects.toThrow("exactly");
  await transaction((tx) => contribute(tx, friend, budget));
  await transaction((tx) =>
    contribute(tx, learner, { ...budget, savings: 1500, essentials: 3000 }),
  );
  const [updated] = await transaction((tx) => leagues(tx, friend));
  expect(updated.challenge.total).toBe(1);
  expect(updated.challenge.budget).toEqual({
    n: 2,
    essentials: 2750,
    savings: 1750,
    optional: 500,
  });
  expect(updated.invite).toBeNull();
  await transaction((tx) =>
    contribute(tx, friend, {
      kind: "report",
      league: g.id,
      reason: "Please review this league",
    }),
  );
  await transaction((tx) =>
    tx.run("INSERT INTO suspended_leagues VALUES(?)", [g.id]),
  );
  await expect(
    transaction((tx) => contribute(tx, friend, quiz)),
  ).rejects.toThrow("membership");
});
it("honours quiet hours and prepares one reminder and one email for a repeated schedule", async () => {
  const prefs = {
    remind: "on",
    reminder: "18:00",
    emailRemind: true,
    zone: "Asia/Kolkata",
  };
  expect(reminderWindow(prefs, new Date("2026-01-04T11:00:00Z")).due).toBe(
    false,
  );
  expect(reminderWindow(prefs, new Date("2026-01-04T16:10:00Z")).due).toBe(
    false,
  );
  await transaction((tx) =>
    tx.run("UPDATE profiles SET preferences=?,onboarded=1 WHERE id=?", [
      JSON.stringify(prefs),
      learner,
    ]),
  );
  let calls = 0;
  const provider = {
    async send(id: string) {
      expect(id).toBe(learner);
      calls++;
    },
  };
  const d = new Date("2026-01-04T12:40:00Z");
  expect(await runSchedule(d, provider)).toEqual({
    created: 1,
    prepared: 1,
    delivered: 1,
    failed: 0,
  });
  expect(await runSchedule(d, provider)).toEqual({
    created: 0,
    prepared: 0,
    delivered: 0,
    failed: 0,
  });
  expect(calls).toBe(1);
  const notices = await transaction((tx) =>
    tx.rows("SELECT kind FROM notices WHERE owner=? AND day=?", [
      learner,
      "2026-01-04",
    ]),
  );
  expect(notices.map((n) => n.kind)).toEqual(
    expect.arrayContaining(["weekly", "lesson", "email-delivered"]),
  );
});
it("pins a market seed and fees to the book and validates replay rights", async () => {
  const before = await transaction(marketRules);
  const original = process.env.MARKET_SEED;
  try {
    process.env.MARKET_SEED = "11";
    expect(await transaction(marketRules)).toEqual(before);
  } finally {
    if (original === undefined) delete process.env.MARKET_SEED;
    else process.env.MARKET_SEED = original;
  }
  const bar = synthetic(9).quote(companies[0], 1),
    rows = { PRSM: [bar] },
    rights = {
      provider: "Test replay",
      permissionRecord: "synthetic fixture",
      delayMinutes: 1,
    };
  expect(historicalReplay(rows, rights).quote(companies[0], 1)).toEqual(bar);
  expect(() =>
    historicalReplay(rows, { ...rights, permissionRecord: "" }),
  ).toThrow();
  expect(() =>
    historicalReplay(rows, rights).quote(companies[0], 10),
  ).toThrow();
});
