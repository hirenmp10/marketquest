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
  pilotMentorContext,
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

it("pins the free Gemini adapter to the isolated and confirmed unbilled project", () => {
  vi.stubEnv("AI_PROVIDER", "gemini");
  vi.stubEnv("AI_MODEL", undefined);
  vi.stubEnv("AI_PAID_CALLS_ENABLED", "false");
  vi.stubEnv("AI_GEMINI_FREE_TIER_ENABLED", "true");
  vi.stubEnv("APP_MODE", "hosted");
  vi.stubEnv("APP_ORIGIN", "https://marketquest-auth-test.vercel.app");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://qpfuhlnnlrhvnxakzvld.supabase.co");
  vi.stubEnv("AI_GEMINI_UNBILLED_CONFIRMED", "false");
  try {
    expect(configuredProvider()).toBeNull();
    vi.stubEnv("AI_GEMINI_UNBILLED_CONFIRMED", "true");
    vi.stubEnv("AI_GEMINI_ADULT_AUDIENCE_CONFIRMED", "false");
    expect(configuredProvider()).toBeNull();
    vi.stubEnv("AI_GEMINI_ADULT_AUDIENCE_CONFIRMED", "true");
    vi.stubEnv("AI_MAX_DAILY_REQUESTS", "1000");
    expect(aiConfiguration()).toMatchObject({
      tier: "gemini-free",
      model: "gemini-3.1-flash-lite",
      dailyRequests: 300,
    });
    vi.stubEnv("AI_PAID_CALLS_ENABLED", "true");
    expect(configuredProvider()).toBeNull();
    vi.stubEnv("AI_PAID_CALLS_ENABLED", "false");
    vi.stubEnv("AI_MODEL", "gemini-pro");
    expect(configuredProvider()).toBeNull();
    vi.stubEnv("AI_MODEL", undefined);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://vzdjnezimyxueawurdbc.supabase.co");
    expect(configuredProvider()).toBeNull();
  } finally {
    vi.unstubAllEnvs();
  }
});

it("selects public curriculum locally without forwarding the learner input or style text", () => {
  const result = pilotMentorContext(
    "My medical bill for ₹8491 and address example@test.invalid. What is allowance?",
    "private style marker",
    "Credit scores",
  );
  expect(result.style).toBe("Beginner");
  expect(result.references).toContainEqual(expect.objectContaining({ title: "Credit scores" }));
  expect(JSON.stringify(result)).not.toMatch(/example@test|8491|medical bill|private style marker/);
});
