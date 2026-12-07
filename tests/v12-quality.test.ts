import { beforeAll, expect, it } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  coach,
  coachFeedback,
  coachQuestion,
  matchCoachTopics,
} from "../lib/coach";
import { objectives } from "../lib/curriculum";
import { transaction } from "../lib/db";
import { identify } from "../lib/identity";
import { answer, assign, createLesson, seed } from "../lib/lessons";
import { recommendObjective } from "../lib/learning";
import { calculate, calculators } from "../lib/finance";
import { expertExercise } from "../lib/advanced";
import { fee } from "../lib/trading";
import { isolatedReviewOrigin } from "../lib/request";
import {
  parentSection,
  primarySections,
  views,
} from "../components/navigation";

beforeAll(async () => {
  process.env.APP_MODE = "local";
  process.env.MQ_DATA_DIR = mkdtempSync(join(tmpdir(), "mq-quality-"));
  await transaction(seed);
});
const learner = () =>
  transaction(async (tx) => (await identify(tx, null, undefined, true)).id);
const ask = (owner: string, input: object) =>
  transaction((tx) => coach(tx, owner, coachQuestion.parse(input)));

it("resolves objective aliases, Indian abbreviations, controlled typos and cross-topic comparisons", async () => {
  expect(matchCoachTopics("what is compund interest")[0]?.topic.id).toBe("2-4");
  expect(matchCoachTopics("What's a CIBIL score?")[0]?.topic.id).toBe("4-4");
  expect(matchCoachTopics("How does UPI work?")[0]?.topic.id).toBe("3-2");
  expect(matchCoachTopics("FD withdrawal")[0]?.topic.id).toBe("3-3");
  expect(matchCoachTopics("How do tidal turbines work?")).toEqual([]);
  const owner = await learner();
  const compare = await ask(owner, {
    question: "How does an ETF differ from a mutual fund?",
  });
  expect(compare.topics).toEqual(["5-3", "5-4"]);
  expect(compare.text).toContain("net asset value");
  expect(compare.text).not.toMatch(/\bSIP\b/);
  expect((await ask(owner, { question: "How is an ETF different from a mutual fund?" })).text).toContain("net asset value");
  expect((await ask(owner, { question: "What is a stock?" })).text).toContain("fraction of a company");
  expect((await ask(owner, { question: "What is money?" })).text).toContain("accept in payment");
  expect((await ask(owner, { question: "How can a profitable company run out of cash?" })).text).toContain("₹8,000 until the customer pays");
  expect((await ask(owner, { question: "Does diversification erase market-wide losses?" })).text).toContain("can still lose value");
  expect((await ask(owner, { question: "What is the difference between market capitalization and enterprise value?" })).text).toContain("₹120 crore");
  expect((await ask(owner, { question: "FD vs RD" })).text).toContain(
    "one lump sum",
  );
  expect(
    (await ask(owner, { question: "tell me about interest" })).suggestions,
  ).toHaveLength(3);
});

it("retains the prior objective for a real follow-up and declines unrelated questions", async () => {
  const owner = await learner();
  const start = await ask(owner, { question: "Explain compound interest" });
  expect(start.topics).toEqual(["2-4"]);
  expect(
    (
      await ask(owner, {
        question: "Can you explain that in steps?",
        topics: start.topics,
      })
    ).topics,
  ).toEqual(["2-4"]);
  const unrelated = await ask(owner, {
    question: "How do tidal turbines work?",
    topics: start.topics,
  });
  expect(unrelated.topics).toEqual([]);
  expect(unrelated.text).toContain("outside the reviewed curriculum");
  expect(
    (await ask(owner, { question: "Should I buy Nifty?" })).text,
  ).toContain("registered adviser");
});

it("explains the concept before the requested example and increases how much reasoning each exercise needs", async () => {
  const owner = await learner();
  const explanation = await ask(owner, {
    question: "Explain compound interest simply with an example of ₹10,000 at 10% over two years",
  });
  expect(explanation.text).toMatch(/^Interest is added to your balance/);
  expect(explanation.text).toContain("Example · Principal: ₹10,000.00");
  expect(explanation.text).toContain("Interest earned: ₹12,100.00 − ₹10,000.00 = ₹2,100.00");
  const prompts = [/first year\?$/, /year two alone\?$/, /excluding the money added|after its fee/];
  let contextLevel = "Foundation";
  let previous: string | undefined;
  let scenario = "";
  for (const [i, nextLevel] of ["Practice", "Mastery", "Expert"].entries()) {
    const reply = await ask(owner, {
      question: "Give me a harder question",
      topics: explanation.topics,
      contextLevel,
      previous,
    });
    if (!("practice" in reply) || !reply.practice) throw new Error("Missing practice");
    expect(reply.level).toBe(nextLevel);
    expect(reply.practice.scenario).toMatch(prompts[i]);
    contextLevel = nextLevel;
    previous = reply.practice.id;
    scenario = reply.practice.scenario;
  }
  const alternative = await ask(owner, { action: "harder", topics: explanation.topics, contextLevel, previous });
  if (!("practice" in alternative) || !alternative.practice) throw new Error("Missing case");
  expect(alternative.practice.scenario).toMatch(scenario.includes("excluding the money added") ? /after its fee/ : /excluding the money added/);
});

it("uses admitted learners' objective knowledge only after opt-in, with independent overrides", async () => {
  const [younger, beginner] = await Promise.all([learner(), learner()]);
  await transaction(async (tx) => {
    await tx.run("INSERT INTO mastery VALUES(?,?,?,?,?)", [
      younger,
      "2-4",
      4,
      4,
      "2030-01-01",
    ]);
    await tx.run("UPDATE profiles SET adult=0,preferences=? WHERE id=?", [
      JSON.stringify({ minutes: "5" }),
      younger,
    ]);
    await tx.run("UPDATE profiles SET adult=1 WHERE id=?", [beginner]);
  });
  const question = "Explain compounding";
  const baseline = await ask(beginner, { question, learning: true });
  const expert = await ask(younger, { question, learning: true });
  expect(expert).toMatchObject({
    title: "Compound interest",
    level: "Expert",
    minutes: 5,
  });
  expect(baseline).toMatchObject({
    title: "Compound interest",
    level: "Foundation",
  });
  expect(expert.text).toContain("growth factor");
  expect(baseline.text).toContain("bigger balance");
  expect((await ask(younger, { question })).text).toBe(baseline.text);
  expect(await ask(beginner, { question, level: "Expert" })).toMatchObject({
    level: "Expert",
  });
  expect(
    await ask(younger, { question: "What is UPI?", learning: true }),
  ).toMatchObject({ level: "Foundation" });
});

it("gives exact feedback on a wrong choice, recommends revision, and rejects mastery from shuffled replays", async () => {
  const owner = await learner();
  const exercise = await ask(owner, {
    action: "practice",
    topics: ["2-4"],
    level: "Expert",
  });
  if (!("practice" in exercise) || !exercise.practice)
    throw new Error("Missing practice");
  const lesson = exercise.practice;
  expect(lesson.correct).toBeUndefined();
  const [saved] = await transaction((tx) =>
    tx.rows<{ body: string }>("SELECT body FROM lessons WHERE id=?", [
      lesson.id,
    ]),
  );
  const original = JSON.parse(saved.body);
  const result = await transaction((tx) =>
    coachFeedback(tx, owner, lesson.id, (original.correct + 1) % 3),
  );
  expect(result.ok).toBe(false);
  expect(result.chosen).toBe(original.choices[(original.correct + 1) % 3]);
  expect(result.correctAnswer).toBe(original.choices[original.correct]);
  expect(result.reason).toMatch(/interest/i);
  expect(result.reason).not.toBe(original.reason);
  await Promise.all([0, 1].map(() =>
    transaction((tx) => coachFeedback(tx, owner, lesson.id, (original.correct + 1) % 3)),
  ));
  const [evidence] = await transaction((tx) => tx.rows<{ attempts: number }>(
    "SELECT attempts FROM mastery WHERE owner=? AND objective='2-4'", [owner],
  ));
  expect(evidence.attempts).toBe(1);
  const revision = await ask(owner, { action: "revision", learning: true });
  expect(revision).toMatchObject({ topics: ["2-4"] });
  expect(revision.text).toMatch(/recent answer/);

  const a = await transaction((tx) => assign(tx, owner, "1-1"));
  await transaction((tx) =>
    answer(tx, owner, a.id, createLesson("1-1", 0, 0).correct),
  );
  const same = await transaction((tx) =>
    assign(tx, owner, "1-1", { level: "Foundation" }),
  );
  expect(same.id).not.toBe(a.id);
  await transaction((tx) =>
    answer(tx, owner, same.id, createLesson("1-1", 1, 0).correct),
  );
  const [mastery] = await transaction((tx) =>
    tx.rows<{ score: number }>(
      "SELECT score FROM mastery WHERE owner=? AND objective='1-1'",
      [owner],
    ),
  );
  expect(mastery.score).toBe(1);
  const xp = await transaction((tx) =>
    tx.rows("SELECT event FROM xp WHERE owner=?", [owner]),
  );
  expect(xp).toEqual([{ event: "lesson/1-1" }]);
});

it("teaches multi-step case reasoning for all 61 objectives and links valid prerequisites", () => {
  expect(objectives).toHaveLength(61);
  for (const topic of objectives) {
    const basic = createLesson(topic.id, 0, 0);
    const expert = createLesson(topic.id, 0, 4);
    expect(expert.scenario).not.toBe(basic.scenario);
    expect(expert.scenario).not.toContain(
      "Then consider this related decision",
    );
    expect(expert.reason.length).toBeGreaterThan(35);
    expect(expert.choices[expert.correct]).toBeTruthy();
    expect(new Set(expert.choices).size).toBe(3);
    expect(
      expert.prerequisites.every((name) =>
        objectives.some(
          (other) => other.title === name && other.id !== topic.id,
        ),
      ),
    ).toBe(true);
  }
  expect(
    recommendObjective(
      [{ objective: "2-4", score: 4, attempts: 4, review: "2020-01-02" }],
      objectives.map((o) => o.id),
    ).id,
  ).toBe("2-4");
});

it("uses independently calculated INR and time values, including non-amortizing debt and fee rounding", async () => {
  const run = (name: string, values: number[]) =>
    calculate(
      calculators.find((item) => item.name === name)!,
      values,
    );
  expect(run("Allowance budget", [8000, 3400, 1100, 400, 500])).toBe(2600);
  expect(run("Emergency fund", [7750, 4])).toBe(31000);
  expect(run("Savings goal", [1000, 999, 0])).toBeNull();
  expect(run("Savings goal", [1000, 1000, 0])).toBe(0);
  expect(run("Simple interest", [2000, 5, 2])).toBe(200);
  expect(run("Compound interest", [2000, 5, 2])).toBeCloseTo(2205, 8);
  expect(run("Inflation", [1000, 5, 2])).toBeCloseTo(1102.5, 8);
  expect(run("EMI calculator", [1000, 0, 4])).toBe(250);
  expect(run("EMI calculator", [1000, 12, 2])).toBeCloseTo(507.5124, 4);
  expect(run("EMI calculator", [1000, 12, 2.5])).toBeNull();
  expect(run("Credit card repayment", [10000, 30, 250])).toBeNull();
  expect(run("Credit card repayment", [10000, 0, 3000])).toBe(4);
  expect(run("Credit card repayment", [25220, 60, 9261])).toBe(3);
  expect(run("Credit card repayment", [25220, 60, 9260.99])).toBe(4);
  expect(run("Break-even point", [100, 65, 30])).toBe(3);
  expect(run("Break-even point", [100, 30, 30])).toBeNull();
  expect(run("Insurance cover gap", [80000, 60000, 10000])).toBe(20000);
  expect(fee(1001)).toBe(2); // Paise, rounded upward from 1.001 paise.
  expect(expertExercise("4-1", 3000, 200)?.value).toBe(460); // ₹3,060 versus ₹2,600.
  expect(expertExercise("5-5", 3000, 200)?.value).toBe(3620);
  const owner = await learner();
  const worked = await ask(owner, {
    question: "Calculate compound interest on ₹10,000 at 10% for 2 years",
  });
  expect(worked.text).toContain("Principal: ₹10,000.00");
  expect(worked.text).toContain("Interest earned: ₹12,100.00 − ₹10,000.00 = ₹2,100.00");
  expect(worked.text).toContain("Ending balance before taxes or fees: ₹12,100.00");
  expect((await ask(owner, {
    question: "How much interest will 10000 rupees earn if compounded at 10% for two years?",
  })).text).toContain("₹2,100.00");
  expect((await ask(owner, {
    question: "What happens to ₹10,000 purchasing power after two years of inflation at 10%?",
  })).text).toContain("₹8,264.46");
  const loan = await ask(owner, {
    question: "Calculate the total cost with a ₹500 upfront fee on a ₹10,000 loan at 0% for 10 months",
  });
  expect(loan.text).toContain("Total interest: ₹0.00");
  expect(loan.text).toContain("Total of instalments: ₹10,000.00");
  expect(loan.text).toContain("Total paid including the fee: ₹10,500.00");
  expect(loan.text).toContain("Borrowing cost above the principal: ₹500.00");
  const purchasingPower = await ask(owner, {
    question: "Calculate purchasing power of ₹10,000 after two years of inflation at 10%",
  });
  expect(purchasingPower.text).toContain("₹8,264.46 in today’s rupees");
  expect((await ask(owner, {
    question: "Calculate compound interest on ₹10,000 at 10% for 2 years compounded monthly",
  })).text).toContain("supports annual compounding");
  const cagr = await ask(owner, {
    question: "CAGR from ₹10,000 to ₹12,100 for 2 years",
  });
  expect(cagr.text).toContain("CAGR is 10%");
});

it("assigns all existing routes to one primary parent, except the global notifications action", () => {
  expect(primarySections.map(([, name]) => name)).toEqual([
    "Home",
    "Learn",
    "Market",
    "Coach",
    "More",
  ]);
  expect(parentSection("quests")).toBe("learn");
  expect(parentSection("portfolio")).toBe("market");
  expect(parentSection("notices")).toBeNull();
  expect(
    views
      .filter((item) => item !== "notices")
      .every((item) => parentSection(item)),
  ).toBe(true);
});

it("permits only the exact immutable origin on the isolated review with the flag enabled", () => {
  const host = "marketquest-auth-test-abc123-marketquest.vercel.app";
  const settings = {
    VERCEL: "1",
    VERCEL_URL: host,
    MQ_ISOLATED_REVIEW: "true",
    NEXT_PUBLIC_SUPABASE_URL: "https://qpfuhlnnlrhvnxakzvld.supabase.co",
    APP_ORIGIN: "https://marketquest-auth-test.vercel.app",
  };
  expect(isolatedReviewOrigin("https://" + host, settings)).toBe(true);
  expect(isolatedReviewOrigin("https://another-" + host, settings)).toBe(false);
  expect(
    isolatedReviewOrigin("https://" + host, {
      ...settings,
      MQ_ISOLATED_REVIEW: "false",
    }),
  ).toBe(false);
  expect(
    isolatedReviewOrigin("https://" + host, {
      ...settings,
      NEXT_PUBLIC_SUPABASE_URL: "https://vzdjnezimyxueawurdbc.supabase.co",
    }),
  ).toBe(false);
});
