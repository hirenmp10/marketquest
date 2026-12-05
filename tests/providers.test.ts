import { beforeAll, it, expect, vi } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { transaction } from "../lib/db";
import { identify } from "../lib/identity";
import { assign, createLesson, seed } from "../lib/lessons";
import {
  adaptiveMentor,
  aiConfiguration,
  configuredProvider,
  prepareDraft,
  validateGenerated,
} from "../lib/ai";
// Both official SDKs are replaced in this test process. No transport is invoked.
const fake = vi.hoisted(() => ({ completion: vi.fn(), gemini: vi.fn() }));
vi.mock("openai", () => ({
  default: class {
    chat = { completions: { create: fake.completion } };
  },
}));
vi.mock("@google/genai", () => ({
  ThinkingLevel: { MINIMAL: "MINIMAL" },
  GoogleGenAI: class {
    models = { generateContent: fake.gemini };
  },
}));
let owner: string;
beforeAll(async () => {
  process.env.APP_MODE = "local";
  process.env.MQ_DATA_DIR = mkdtempSync(join(tmpdir(), "mq-ai-"));
  owner = await transaction(async (tx) => {
    await seed(tx);
    return (await identify(tx, null, undefined, true)).id;
  });
  Object.assign(process.env, {
    AI_PAID_CALLS_ENABLED: "true",
    AI_GEMINI_ADULT_AUDIENCE_CONFIRMED: "true",
    AI_MODEL: "fixture-model",
    OPENAI_API_KEY: "test-only",
    GEMINI_API_KEY: "test-only",
    AI_DAILY_BUDGET: "20000",
    AI_MAX_REQUESTS_PER_USER: "4",
  });
});
it("generates one private draft, consumes measured tokens, and serves it only after review", async () => {
  process.env.AI_PROVIDER = "openai";
  const base = createLesson("1-1", 0, 0);
  fake.completion.mockResolvedValue({
    choices: [
      {
        message: {
          content: JSON.stringify({ ...base, title: "Campus essentials" }),
        },
      },
    ],
    usage: { total_tokens: 600 },
  });
  await Promise.all([prepareDraft(owner, "1-1"), prepareDraft(owner, "1-1")]);
  expect(fake.completion).toHaveBeenCalledTimes(1);
  const [draft] = await transaction((tx) =>
    tx.rows("SELECT * FROM lessons WHERE source='openai'"),
  );
  expect(draft.status).toBe("pending");
  expect(
    (await transaction((tx) => assign(tx, owner, "1-1"))).source,
  ).toContain("Offline");
  await transaction((tx) =>
    tx.run("UPDATE lessons SET status='approved' WHERE id=?", [draft.id]),
  );
  const l = await transaction((tx) => assign(tx, owner, "1-1"));
  expect(l.source).toBe("Reviewed AI cache");
  expect(l.title).toBe("Campus essentials");
  expect(l.correct).toBeUndefined();
  const [usage] = await transaction((tx) =>
    tx.rows("SELECT tokens FROM ai_usage"),
  );
  expect(usage.tokens).toBe(600);
  expect(() =>
    validateGenerated(base, { ...base, correct: (base.correct + 1) % 3 }),
  ).toThrow("verified");
});
it("validates Gemini reference selections, uses cache and honours the budget", async () => {
  process.env.AI_PROVIDER = "gemini";
  fake.gemini.mockResolvedValue({
    text: '{"primary":1,"followup":2,"explanation":"Keep a written budget and compare planned spending with the amount left."}',
    usageMetadata: { totalTokenCount: 60 },
  });
  const fallback = {
    source: "Offline",
    text: "Compare your allowance and expenses.",
  };
  expect(
    (await adaptiveMentor(owner, "What is budgeting?", "Beginner", fallback))
      .source,
  ).toBe("AI-guided reference tutor");
  expect(
    (await adaptiveMentor(owner, "What is budgeting?", "Beginner", fallback))
      .source,
  ).toContain("Cached");
  expect(fake.gemini).toHaveBeenCalledTimes(1);
  process.env.AI_DAILY_BUDGET = "0";
  expect(
    (
      await adaptiveMentor(
        owner,
        "How does interest work?",
        "Beginner",
        fallback,
      )
    ).source,
  ).toContain("fallback");
  expect(fake.gemini).toHaveBeenCalledTimes(1);
});

it("keeps the Gemini free gate separate, validates consent and sends bounded follow-up context", async () => {
  vi.stubEnv("AI_PROVIDER", "gemini");
  vi.stubEnv("AI_MODEL", undefined);
  vi.stubEnv("AI_PAID_CALLS_ENABLED", "false");
  vi.stubEnv("AI_GEMINI_FREE_TIER_ENABLED", "true");
  vi.stubEnv("AI_DAILY_BUDGET", "30000");
  vi.stubEnv("AI_MAX_DAILY_REQUESTS", "3");
  try {
    vi.stubEnv("AI_GEMINI_ADULT_AUDIENCE_CONFIRMED", "false");
    expect(configuredProvider()).toBeNull();
    vi.stubEnv("AI_GEMINI_ADULT_AUDIENCE_CONFIRMED", "true");
    expect(aiConfiguration()).toMatchObject({
      tier: "gemini-free",
      model: "gemini-3.1-flash-lite",
    });
    const fallback = {
      source: "Offline",
      text: "Compare a savings plan to your budget.",
    };
    const question = "How can I start with my monthly allowance?";
    const previousQuestion = "How do emergency funds work?";
    const before = fake.gemini.mock.calls.length;
    expect(
      await adaptiveMentor(owner, question, "Beginner", fallback, {
        previousQuestion,
      }),
    ).toEqual(fallback);
    expect(fake.gemini).toHaveBeenCalledTimes(before);
    expect(
      (
        await adaptiveMentor(owner, question, "Beginner", fallback, {
          previousQuestion,
          cloudConsent: true,
        })
      ).source,
    ).toBe("AI-guided reference tutor");
    expect(fake.gemini).toHaveBeenCalledTimes(before + 1);
    expect(fake.gemini.mock.lastCall?.[0]).toMatchObject({
      model: "gemini-3.1-flash-lite",
      config: { thinkingConfig: { thinkingLevel: "MINIMAL" } },
    });
    expect(fake.gemini.mock.lastCall?.[0].contents).toContain(previousQuestion);
    const privateReply = await adaptiveMentor(
      owner,
      "Can you explain this transfer?",
      "Beginner",
      fallback,
      { previousQuestion: "My reference number is 123456789012", cloudConsent: true },
    );
    expect(privateReply.source).toContain("personal details kept local");
    expect(fake.gemini).toHaveBeenCalledTimes(before + 1);
    await adaptiveMentor(owner, "What is an expense?", "Beginner", fallback, {
      cloudConsent: true,
    });
    expect(fake.gemini).toHaveBeenCalledTimes(before + 1);
    vi.stubEnv("AI_PAID_CALLS_ENABLED", "true");
    expect(configuredProvider()).toBeNull();
  } finally {
    vi.unstubAllEnvs();
  }
});
