import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { transaction } from "../lib/db";
import { identify } from "../lib/identity";
import {
  applyCoaching,
  gradeDaily,
  learningDay,
  prepareDaily,
} from "../lib/daily";
import { runSchedule } from "../lib/notifications";
import { seed } from "../lib/lessons";
import { observations } from "../lib/observations";
import { companies, synthetic } from "../lib/market";
import { fictionalEarnings } from "../lib/providers";
let owner: string, other: string;
const day = new Date("2026-12-06T12:30:00Z");
beforeAll(async () => {
  process.env.APP_MODE = "local";
  process.env.MQ_DATA_DIR = mkdtempSync(join(tmpdir(), "mq-phase2-test-"));
  process.env.AI_PAID_CALLS_ENABLED = "false";
  [owner, other] = await transaction(async (tx) => {
    await seed(tx);
    const a = await identify(tx, null, undefined, true),
      b = await identify(tx, null, undefined, true);
    await tx.run("UPDATE profiles SET onboarded=1,preferences=? WHERE id=?", [
      JSON.stringify({ remind: "off", minutes: "30" }),
      a.id,
    ]);
    return [a.id, b.id];
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
it("prepares learning without reminder consent and resumes a scheduled or on-demand session", async () => {
  expect(learningDay("Asia/Kolkata", new Date("2026-12-05T19:00:00Z"))).toBe(
    "2026-12-06",
  );
  expect((await runSchedule(day, null)).created).toBe(0);
  await runSchedule(day, null);
  const plan = await prepareDaily(owner, day);
  expect(plan.weekly).toBe(true);
  expect(plan.minutes).toBe(30);
  expect(await prepareDaily(owner, day)).toEqual(plan);
  expect(plan.questions[0]).not.toHaveProperty("correct");
  const row = await transaction((tx) =>
    tx.rows<{ plan: string }>("SELECT plan FROM daily_sessions WHERE owner=?", [
      owner,
    ]),
  );
  expect(row).toHaveLength(1);
  const saved = JSON.parse(row[0].plan);
  const picks = saved.questions.map((q: { correct: number }) => q.correct);
  await expect(
    transaction((tx) => gradeDaily(tx, other, plan.day, picks)),
  ).rejects.toThrow("Open your daily");
  const grade = () =>
    transaction((tx) => gradeDaily(tx, owner, plan.day, picks));
  const [a, b] = await Promise.all([grade(), grade()]);
  expect(a).toEqual(b);
  expect(a.xp).toBe(picks.length * 10);
  expect((await prepareDaily(owner, day)).result).toEqual(a);
  const nextDay = new Date(+day + 86400000);
  expect((await runSchedule(nextDay, null)).prepared).toBeGreaterThan(0);
  expect((await runSchedule(nextDay, null)).prepared).toBe(0);
  expect((await prepareDaily(owner, day)).result).toEqual(a);
  const tomorrow = await prepareDaily(owner, nextDay);
  expect(tomorrow.questions[0].prompt).not.toBe(plan.questions[0].prompt);
  const coaching = {
    lesson: "Compare spending with income before planning.",
    revision: "Review the cost of a savings decision.",
    challenge: "Investigate a fictional change in demand.",
    feedback: "Distinguish total revenue from cost.",
    exercise: "margin",
    units: 3,
    amount: 95,
  };
  const trained = applyCoaching(saved, coaching);
  expect(trained.questions[0].choices[trained.questions[0].correct]).toBe("45");
  expect(() => applyCoaching(saved, { ...coaching, amount: -1 })).toThrow();
  expect(() =>
    applyCoaching(saved, {
      ...coaching,
      challenge: "Buy now for a guaranteed profit",
    }),
  ).toThrow();
});
it("keeps economic and quoted data permission gated and out of simulated trading", async () => {
  const transport = vi.fn();
  vi.stubGlobal("fetch", transport);
  expect((await observations("economic")).status).toBe("disabled");
  expect(transport).not.toHaveBeenCalled();
  for (const [key, value] of Object.entries({
    ECONOMIC_ENABLED: "true",
    ECONOMIC_URL: "https://feed.example/series",
    ECONOMIC_SOURCE: "Authorized fixture",
    ECONOMIC_PERMISSION_RECORD: "fixture license",
  }))
    vi.stubEnv(key, value);
  transport.mockResolvedValue(
    new Response(
      JSON.stringify({
        items: [
          {
            label: "Index",
            value: 104,
            unit: "points",
            asOf: "2025-01-01T00:00:00Z",
          },
        ],
      }),
    ),
  );
  expect((await observations("economic")).items[0].value).toBe(104);
  expect((await observations("quote")).status).toBe("disabled");
  const c = companies[0],
    quote = synthetic(42, 3, 90).quote(c, 4000);
  expect(synthetic(42, 3, 90).quote(c, 4000 + 10080).close).toBe(quote.close);
  const e = fictionalEarnings(c, 5000, 90);
  expect(e.profit).toBe(e.revenue - e.costs);
  expect(fictionalEarnings(c, 5090, 90)).not.toEqual(e);
});

it("uses missed practice in the next plan and schedules learners who completed the welcome tour", async () => {
  const learner = await transaction(async (tx) => {
    const { id } = await identify(tx, null, undefined, true);
    await tx.run("UPDATE profiles SET preferences=? WHERE id=?", [
      JSON.stringify({
        onboarding: JSON.stringify({ step: 14, status: "complete", revision: 1 }),
        level: "Confident", minutes: "30", goal: "Manage my allowance", difficulty: "Challenge",
      }), id,
    ]);
    return id;
  });
  const firstDay = new Date("2026-12-08T12:00:00Z");
  vi.setSystemTime(firstDay);
  await runSchedule(firstDay, null);
  const [scheduled] = await transaction((tx) => tx.rows<{ plan: string }>(
    "SELECT plan FROM daily_sessions WHERE owner=? AND day=?", [learner, "2026-12-08"],
  ));
  expect(scheduled).toBeTruthy();
  const plan = await prepareDaily(learner, firstDay);
  const raw = JSON.parse(scheduled.plan);
  const wrong = raw.questions.map((q: { correct: number }) => (q.correct + 1) % 3);
  const result = await transaction((tx) => gradeDaily(tx, learner, plan.day, wrong));
  expect(result.feedback[1]).toMatch(/You chose .* The answer is /);
  expect(result.practice).toEqual([{ objective: "1-1", correct: false }]);
  const tomorrow = await prepareDaily(learner, new Date("2026-12-09T12:00:00Z"));
  expect(tomorrow.practiceDifficulty).toBe("Guided");
  expect(tomorrow.revisionReason).toContain("missed recently");
  expect(tomorrow.review).toBe("1-1");
  expect(tomorrow.questions[0].prompt).not.toBe(plan.questions[0].prompt);
});

it("prepares lessons for returning learners without changing their onboarding preferences", async () => {
  const [returning, untouched] = await transaction(async (tx) => {
    const [a, b] = await Promise.all([identify(tx, null, undefined, true), identify(tx, null, undefined, true)]);
    await tx.run("INSERT INTO xp VALUES(?,?,?,?)", [a.id, "lesson/1-1", 40, "2026-12-08"]);
    return [a.id, b.id];
  });
  const scheduled = new Date("2026-12-10T13:00:00Z");
  expect((await runSchedule(scheduled, null)).failed).toBe(0);
  const { rows, profile } = await transaction(async (tx) => ({
    rows: await tx.rows<{ owner: string; plan: string }>(
      "SELECT owner,plan FROM daily_sessions WHERE day=? AND owner IN (?,?)",
      ["2026-12-10", returning, untouched],
    ),
    profile: (await tx.rows("SELECT onboarded,preferences FROM profiles WHERE id=?", [returning]))[0],
  }));
  expect(rows.map((row) => row.owner)).toEqual([returning]);
  expect(JSON.parse(rows[0].plan).objective).toBe("1-2");
  expect(profile).toMatchObject({ onboarded: 0, preferences: "{}" });
  expect((await runSchedule(scheduled, null)).prepared).toBe(0);
});
