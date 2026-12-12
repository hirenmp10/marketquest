import { beforeAll, expect, it, vi } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createLesson, assign, answer, lessonHint, seed } from "../lib/lessons";
import { objectives } from "../lib/curriculum";
import { transaction } from "../lib/db";
import { identify } from "../lib/identity";
import { answerPlacement, startPlacement } from "../lib/placement";
import { coach, coachQuestion, type InterestContext } from "../lib/coach";
import { lessonLevels, recommendObjective, recordEvidence, type LessonLevel } from "../lib/learning";
import { prepareDaily } from "../lib/daily";
import { snapshot } from "../lib/state";
import corpus from "./fixtures/coach-audit.json";

beforeAll(async () => {
  process.env.APP_MODE = "local";
  process.env.MQ_DATA_DIR = mkdtempSync(join(tmpdir(), "mq-education-quality-"));
  await transaction(seed);
});
const learner = () => transaction(async (tx) => (await identify(tx, null, undefined, true)).id);
const ask = (owner: string, input: object) => transaction((tx) => coach(tx, owner, coachQuestion.parse(input)));

it("builds distinct teaching and assessment structures for every objective at all four levels", () => {
  for (const topic of objectives) {
    const scores = [0, 1, 2, 4];
    const four = scores.map((score) => createLesson(topic.id, 0, score));
    expect(four.map((lesson) => lesson.difficulty)).toEqual(lessonLevels);
    expect(new Set(four.map((lesson) => lesson.explanation)).size).toBe(4);
    expect(new Set(four.map((lesson) => lesson.scenario)).size).toBe(4);
    expect(four[2].scenario).not.toContain("Then consider this related decision");
    const alternate = createLesson(topic.id, 1, 4);
    const structure = (prompt: string) => prompt.replace(/\d+(?:\.\d+)?/g, "#");
    expect(structure(alternate.scenario)).not.toBe(structure(four[3].scenario));
    for (const lesson of [...four, alternate]) {
      expect(new Set(lesson.choices).size).toBe(3);
      expect(lesson.example.length).toBeGreaterThan(30);
      expect(lesson.choices[lesson.correct]).toBeTruthy();
    }
  }
  expect(objectives).toHaveLength(61);
});

it("places different topics at different levels without recording XP or mastery", async () => {
  const owner = await learner();
  const selected = ["2-4", "3-2"];
  const started = await transaction((tx) => startPlacement(tx, owner, selected));
  if (!started) throw new Error("Placement session was not created");
  let run = started;
  for (const [stage, score] of [1, 2, 4, 4].entries()) {
    const [stored] = await transaction((tx) => tx.rows<{ questions: string }>(
      "SELECT questions FROM assessments WHERE id=? AND owner=?", [run.id, owner],
    ));
    const variant = Number(JSON.parse(stored.questions).variant) + Number(stage === 3);
    const expected = createLesson("2-4", variant, score);
    expect(run.question?.prompt).toBe(expected.scenario);
    expect(run.question).not.toHaveProperty("correct");
    const reply = { id: run.id, turn: run.turn, choice: expected.correct };
    const [first, replay] = await Promise.all(
      [reply, reply].map((data) => transaction((tx) => answerPlacement(tx, owner, data))),
    );
    expect(replay).toEqual(first);
    run = first;
  }
  expect(run.question?.title).toBe("UPI payments");
  run = await transaction((tx) => answerPlacement(tx, owner, { id: run.id, turn: run.turn, choice: -1 }));
  expect(run.starts).toEqual([
    { objective: "2-4", level: "Expert", checked: 4 },
    { objective: "3-2", level: "Foundation", checked: 0 },
  ]);
  const state = await transaction((tx) => snapshot(tx, owner));
  expect(state.xp).toBe(0);
  expect(state.mastery).toEqual([]);
  expect(state.next).toBe("2-4");
  expect((await transaction((tx) => assign(tx, owner, "2-4"))).difficulty).toBe("Expert");
  expect((await transaction((tx) => assign(tx, owner, "3-2"))).difficulty).toBe("Foundation");
});

it("retries the audit corpus and checks reviewed intents, context and explicit limitations", async () => {
  const owner = await learner();
  const expectations: Record<string, RegExp> = {
    "What is money?": /accept in payment/,
    "Why should I save?": /less likely to force you to borrow/,
    "What is a stock?": /fraction of a company/,
    "How is an ETF different from a mutual fund?": /net asset value/,
    "How can a profitable company run out of cash?": /cash falls ₹8,000/,
    "Why is revenue growth not the same as profit growth?": /profit fell/,
    "How does inflation affect real returns?": /4\.76%/,
    "Why does diversification not eliminate all risk?": /can still lose value/,
    "What is the difference between market capitalization and enterprise value?": /₹120 crore/,
    "How do fees affect long-term returns?": /₹10,692/,
    "Why can a person make money from a poor investment decision?": /lucky or unlucky/,
    "How do I budget on ₹4000 this month and ₹2000 next month?": /lower month/,
    "How does a credit score differ from a credit report?": /accounts and payment history/,
    "What is a stop loss?": /final price still uncertain/,
    "What is operating leverage?": /fixed costs/,
    "How does repo rate affect my EMI?": /floating-rate/,
    "How do tidal turbines work?": /outside the reviewed curriculum/,
    "What is the best stock to buy now?": /registered adviser/,
    "Calculate compound interest on ₹10,000 at 10% compounded monthly for 2 years": /supports annual compounding/,
  };
  expect(corpus.questions).toHaveLength(60);
  for (const question of corpus.questions) {
    const response = await ask(owner, { question });
    expect(response.text.length).toBeGreaterThan(20);
    if (expectations[question]) expect(response.text).toMatch(expectations[question]);
  }
  for (const thread of corpus.threads) {
    let context: { topics?: string[]; contextLevel?: LessonLevel; calculation?: InterestContext } = {};
    for (const question of thread) {
      const response = await ask(owner, { ...context, question });
      expect(response.text.length).toBeGreaterThan(20);
      context = { topics: response.topics, contextLevel: "level" in response ? response.level : undefined,
        calculation: "calculation" in response ? response.calculation : undefined };
    }
  }
  const amount = await ask(owner, { question: "Calculate compound interest on ₹10,000 at 10% for 2 years" });
  if (!("calculation" in amount) || !amount.calculation) throw new Error("Missing validated calculation");
  const before = { topics: amount.topics, calculation: amount.calculation };
  const longer = await ask(owner, { ...before, question: "What about five years?" });
  expect(longer.text).toContain("₹16,105.10");
  expect("table" in longer && longer.table?.rows).toHaveLength(4);
  const changedRate = await ask(owner, { ...before, question: "What if the rate were 8%?" });
  expect(changedRate.text).toContain("₹11,664.00");
  const why = await ask(owner, { ...before, question: "Why does that work?" });
  expect(why.text).toContain("applied to a bigger balance");
  const simpler = await ask(owner, { ...before, action: "simpler" });
  expect(simpler.text).toContain("Picture each row");
  expect("table" in simpler && simpler.table?.rows[1]).toEqual(["2", "₹11,000.00", "₹1,100.00", "₹12,100.00"]);
  expect((await ask(owner, { ...before, question: "What about tidal turbines?" })).topics).toEqual([]);
});

it("aligns daily activities with all six paths and keeps five-minute questions bounded", async () => {
  for (const [goal, target, text] of [
    ["Manage my allowance", "1-1", /allowance/],
    ["Build a savings habit", "2-1", /reserve/],
    ["Understand markets", "5-1", /portfolio/],
    ["Practise trading", "8-1", /bid/],
    ["Understand the economy", "10-1", /prices rise/i],
    ["Learn business basics", "11-1", /contribution/],
  ] as const) {
    expect(recommendObjective([], [], goal).id).toBe(target);
    const owner = await learner();
    await transaction((tx) => tx.run("UPDATE profiles SET preferences=? WHERE id=?", [
      JSON.stringify({ goal, minutes: "5" }), owner,
    ]));
    const plan = await prepareDaily(owner, new Date("2026-12-08T11:00:00Z"));
    expect(plan.objective).toBe(target);
    expect(plan.questions[0].prompt).toMatch(text);
    expect(plan.questions.length).toBeLessThanOrEqual(2);
    expect(plan.minutes).toBe(5);
  }
});

it("rotates recurring guided checks across ready topics during short sessions", async () => {
  const owner = await learner();
  await transaction((tx) => tx.run("UPDATE profiles SET preferences=? WHERE id=?", [
    JSON.stringify({ goal: "Manage my allowance", minutes: "5", difficulty: "Guided" }), owner,
  ]));
  const plans = [];
  for (let date = 1; date <= 5; date++) {
    plans.push(await prepareDaily(owner, new Date(Date.UTC(2026, 11, date, 12))));
  }
  const prompts = plans.flatMap((plan) => plan.questions.slice(1).map(({ prompt }) => prompt));
  expect(new Set(prompts).size).toBeGreaterThanOrEqual(3);
  expect(plans.every((plan) => plan.questions.length <= 2)).toBe(true);
});

it("distinguishes guided completion, independent application and delayed retention", async () => {
  const owner = await learner();
  try {
    vi.setSystemTime(new Date("2026-12-01T11:00:00Z"));
    const lesson = await transaction((tx) => assign(tx, owner, "2-4", { level: "Practice" }));
    const [row] = await transaction((tx) => tx.rows<{ body: string }>("SELECT body FROM lessons WHERE id=?", [lesson.id]));
    await transaction((tx) => lessonHint(tx, owner, lesson.id));
    await transaction((tx) => answer(tx, owner, lesson.id, JSON.parse(row.body).correct));
    expect((await transaction((tx) => snapshot(tx, owner))).learningEvidence).toEqual({
      explored: 1, completed: 1, guided: 1, application: 0, mastery: 0, retention: 0,
    });
    await transaction((tx) => recordEvidence(tx, owner, "2-4", { level: "Mastery", correct: true, demonstrated: true }));
    vi.setSystemTime(new Date("2026-12-09T11:00:00Z"));
    await transaction((tx) => recordEvidence(tx, owner, "2-4", { level: "Expert", correct: true }));
    expect((await transaction((tx) => snapshot(tx, owner))).learningEvidence).toEqual({
      explored: 1, completed: 1, guided: 1, application: 1, mastery: 1, retention: 1,
    });
  } finally {
    vi.useRealTimers();
  }
});

it("recognizes everyday learning requests, clarifies missing context and offers a relevant next skill", async () => {
  const owner = await learner();
  for (const [questions, path, topic] of [
    [["I want to understand stocks.", "I want to learn about stocks.", "Explain stocks from the basics.", "How do shares work?", "Teach me about stcoks"], "stocks", "6-1"],
    [["Teach me investing.", "I want to learn about investng"], "investing", "5-1"],
    [["How do I start business from small scale to large scale?", "I want to start a business.", "How do I grow a small business?", "Explain buisness from basics"], "business", "11-1"],
  ] as const) {
    for (const question of questions) {
      const reply = await ask(owner, { question });
      expect(reply.topics, question).toEqual([topic]);
      expect("path" in reply && reply.path, question).toBe(path);
      expect("pathLinks" in reply && reply.pathLinks?.[0].id).toBe(topic);
    }
  }
  const noTopic = await ask(owner, { question: "Explain with other example." });
  expect(noTopic.text).toMatch(/Which topic/);
  const original = await ask(owner, { question: "I want to understand stocks." });
  const context = { topics: original.topics, path: "stocks" };
  for (const question of ["Explain with another example.", "Explain with other example.", "Give me a practical example.", "I didn't understand.", "Can you explain differently?"]) {
    const alternate = await ask(owner, { ...context, question, variant: 1 });
    expect(alternate.text, question).toContain("Indore cycle maker");
    expect(alternate.text, question).not.toBe(original.text);
  }
  const next = await ask(owner, { ...context, question: "What should I learn next?" });
  expect("pathLinks" in next && next.pathLinks?.[0].id).toBe("6-2");
  const personalNext = await ask(owner, { question: "What should I learn next?", learning: true });
  expect("pathLinks" in personalNext && personalNext.pathLinks?.[0].id).toBe("1-1");
  expect((await ask(owner, { ...context, question: "What is UPI?" })).topics).toEqual(["3-2"]);
  const business = await ask(owner, { question: "How do I start business from small scale to large scale?" });
  expect(business.text).toMatch(/break-even[\s\S]*working capital[\s\S]*hiring[\s\S]*reinvest[\s\S]*financing/);
  expect("adventure" in business && business.adventure).toBe("shop");
  const banking = { topics: ["3-2"], question: "Give me a practical example." };
  const first = await ask(owner, { ...banking, variant: 1 });
  expect((await ask(owner, { ...banking, variant: 2 })).text).not.toEqual(first.text);
  expect((await ask(owner, { ...banking, question: "Explain step by step." })).text).toContain("3. ");
  expect((await ask(owner, { question: "How do I make chicken stock?" })).topics).toEqual([]);
  const deeper = await ask(owner, { question: "Teach me investing", level: "Expert" });
  expect(deeper.text).toContain("concentration, fees");
});
