import { describe, it, expect } from "vitest";
import { calculate, calculators } from "../lib/finance";
import { companies, synthetic, marketSnapshot } from "../lib/market";
import { createLesson, lessonSchema } from "../lib/lessons";
import {
  dayIST,
  objectives,
  reviewDay,
  streakOf,
  levelOf,
} from "../lib/curriculum";
import { configuredProvider, validateDraft, mentorReply } from "../lib/ai";
import { orderInput } from "../lib/trading";
describe("Finance laboratory", () => {
  const expected = [
    2600, 4290, 20, 22000, 1800, 11910.16, 25431.96, 2307.25, 5093.45, 12,
    1276.28, 50000, 3881.25, 200,
  ];
  calculators.forEach((c, i) =>
    it(c.name, () => {
      const val = calculate(c, c.defaults);
      expect(val).not.toBeNull();
      if (i === 8) {
        const [p, a, b, n] = c.defaults;
        const monthly = (rate: number) =>
          (p * rate) / 1200 / (1 - (1 + rate / 1200) ** -n);
        expect(val).toBeCloseTo((monthly(b) - monthly(a)) * n, 4);
      } else expect(val).toBeCloseTo(expected[i], 0);
    }),
  );
  it("rejects invalid amounts and undefined projections", () => {
    expect(calculate(calculators[7], [100, 0, 0])).toBeNull();
    expect(calculate(calculators[0], [-1, 0, 0, 0, 0])).toBeNull();
    expect(calculate(calculators[6], [100, 0, 12])).toBe(1200);
  });
  it("handles completed goals and credit balances without a monthly payment", () => {
    expect(calculate(calculators[2], [2_000, 2_000, 0])).toBe(0);
    expect(calculate(calculators[2], [2_000, 1_999, 0])).toBeNull();
    expect(calculate(calculators[9], [0, 30, 0])).toBe(0);
    expect(calculate(calculators[9], [10_000, 30, 250])).toBeNull();
  });
});
describe("Academy rules", () => {
  it("has validated content and distinct correct choices for every objective", () => {
    const examples = new Set<string>();
    for (const o of objectives) {
      examples.add(createLesson(o.id, 0, 0).example);
      for (let i = 0; i < 3; i++) {
        const l = createLesson(o.id, i, i);
        expect(lessonSchema.safeParse(l).success).toBe(true);
        expect(new Set(l.choices).size).toBe(3);
      }
    }
    expect(examples.size).toBe(objectives.length);
    expect(createLesson("1-4", 0, 0).scenario).toMatch(/allowance varies/);
  });
  it("schedules review and tolerates the current rest day", () => {
    expect(dayIST(new Date("2026-01-01T20:00:00Z"))).toBe("2026-01-02");
    expect(reviewDay(2, new Date("2026-01-01T00:00:00Z"))).toBe("2026-01-05");
    expect(streakOf(["2026-01-01", "2026-01-02"], "2026-01-03")).toBe(2);
    expect(levelOf(200)).toBe(2);
  });
  it("keeps paid calls off by default and validates generated content", () => {
    expect(configuredProvider()).toBeNull();
    const l = createLesson("1-1", 0, 0);
    expect(() =>
      validateDraft(l, {
        explanation: "A guaranteed profit of 50% for everyone",
        application: "Consider your goals.",
      }),
    ).toThrow();
    expect(() => validateDraft(l, { what: "oops" })).toThrow();
    expect(
      validateDraft(l, {
        explanation: l.explanation,
        application: l.application,
      }).correct,
    ).toBe(l.correct);
  });
  it("blocks personalized trade recommendations", () =>
    expect(
      mentorReply("What stock should I buy?", "Beginner", "", [], ""),
    ).toContain("registered adviser"));
});
describe("Synthetic exchange", () => {
  it("replays seeds and validates every candle", () => {
    for (const c of companies) {
      const a = synthetic(3).quote(c, 1700);
      expect(a).toEqual(synthetic(3).quote(c, 1700));
      expect(a.close).not.toBe(synthetic(5).quote(c, 1700).close);
      expect(a.high).toBeGreaterThanOrEqual(Math.max(a.open, a.close));
      expect(a.low).toBeLessThanOrEqual(Math.min(a.open, a.close));
    }
    expect(marketSnapshot(30)[0].bars).toHaveLength(96);
  });
  it("rejects client-specified execution results", () =>
    expect(orderInput.safeParse({ cash: 100000, price: 1 }).success).toBe(
      false,
    ));
});

it("filters licensed news by publisher, publication time and permitted fields", async () => {
  const { licensedHeadlines } = await import("../lib/news");
  const story = {
    headline: "Local demand changes",
    source: "Example publisher",
    url: "https://news.example/story",
    published: "2026-01-01T00:00:00Z",
    topic: "prices",
    articleText: "Excluded text",
  };
  const shown = licensedHeadlines(
    {
      headlines: [
        story,
        { ...story, url: "https://other.example/item" },
        { ...story, published: "2030-01-01T00:00:00Z" },
      ],
    },
    ["news.example"],
    Date.parse("2026-01-02T00:00:00Z"),
  );
  expect(shown).toHaveLength(1);
  expect(shown[0]).not.toHaveProperty("articleText");
  expect(shown[0].context).toContain("inflation");
});
