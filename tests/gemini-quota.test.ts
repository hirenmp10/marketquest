import { mkdtempSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { dayIST } from "../lib/curriculum";
import { transaction } from "../lib/db";
import { geminiQuota, geminiQuotaLimits, pauseGemini, reserveGeminiQuota } from "../lib/gemini-quota";
import { identify } from "../lib/identity";

let owners: string[];
beforeAll(async () => {
  vi.stubEnv("APP_MODE", "local");
  vi.stubEnv("MQ_DATA_DIR", mkdtempSync(join(tmpdir(), "mq-quota-")));
  vi.stubEnv("AI_MAX_DAILY_REQUESTS", "300");
  vi.stubEnv("AI_MAX_REQUESTS_PER_USER", "20");
  vi.stubEnv("AI_GEMINI_MAX_RPM", "10");
  vi.stubEnv("AI_GEMINI_MAX_TPM", "100000");
  vi.stubEnv("AI_DAILY_BUDGET", "600000");
  owners = await transaction((tx) => Promise.all(Array.from({ length: 11 }, async () => (
    await identify(tx, null, undefined, true)
  ).id)));
});
afterAll(() => vi.unstubAllEnvs());

const status = (owner: string, now: Date) => transaction((tx) => geminiQuota(tx, owner, now));
const attempt = (owner: string, now: Date, tokens: number) => transaction(async (tx) => {
  if (!(await reserveGeminiQuota(tx, owner, tokens, now))) return false;
  await tx.run("INSERT INTO ai_usage VALUES(?,?,?,?,?)", [randomUUID(), owner, dayIST(now), tokens, "gemini"]);
  return true;
});

it("accepts the proposed envelope and enforces a rolling minute across a clock boundary", async () => {
  expect(geminiQuotaLimits()).toEqual({
    requestsPerDay: 300, learnerPerDay: 20, requestsPerMinute: 10,
    tokensPerMinute: 100_000, tokensPerDay: 600_000,
  });
  const endOfMinute = new Date("2026-12-20T12:00:59Z");
  const startOfMinute = new Date("2026-12-20T12:01:00Z");
  const calls = await Promise.all(owners.slice(0, 10).map((id) => attempt(id, endOfMinute, 8_000)));
  expect(calls).toEqual(Array(10).fill(true));
  expect(await attempt(owners[10], startOfMinute, 8_000)).toBe(false);
  expect((await status(owners[10], startOfMinute)).remaining).toMatchObject({
    requestsPerDay: 290, requestsPerMinute: 0, tokensPerMinute: 20_000, tokensPerDay: 520_000,
  });
  expect(await attempt(owners[10], new Date("2026-12-20T12:01:59Z"), 8_000)).toBe(true);
});

it("enforces learner spacing and daily fairness with a provider cooldown", async () => {
  const start = Date.parse("2026-12-21T16:00:00Z");
  const now = (offset: number) => new Date(start + offset);
  const [first, second] = owners;
  expect(await attempt(first, now(0), 1_000)).toBe(true);
  expect(await attempt(first, now(14_999), 1_000)).toBe(false);
  expect(await attempt(second, now(14_999), 1_000)).toBe(true);
  for (let i = 1; i < 20; i++)
    expect(await attempt(first, now(i * 60_000), 1_000)).toBe(true);
  expect(await attempt(first, now(20 * 60_000), 1_000)).toBe(false);
  expect((await status(first, now(20 * 60_000))).remaining.learnerPerDay).toBe(0);
  expect((await status(second, now(20 * 60_000))).remaining.learnerPerDay).toBe(19);

  await transaction((tx) => pauseGemini(tx, now(20 * 60_000).getTime()));
  expect(await attempt(second, now(20 * 60_000 + 20_000), 1_000)).toBe(false);
  expect(await attempt(second, now(21 * 60_000), 1_000)).toBe(true);
});

it("rejects oversized reservations and keeps provider and learner day resets distinct", async () => {
  const [first] = owners;
  const beforePacificMidnight = new Date("2026-12-23T07:59:50Z");
  const afterPacificMidnight = new Date("2026-12-23T08:00:06Z");
  expect(await attempt(first, beforePacificMidnight, 70_000)).toBe(true);
  expect(await attempt(first, afterPacificMidnight, 31_000)).toBe(false);
  expect((await status(first, afterPacificMidnight)).remaining).toMatchObject({
    requestsPerDay: 300, learnerPerDay: 19, tokensPerMinute: 30_000, tokensPerDay: 530_000,
  });
});

it("fails closed at both shared daily ceilings", async () => {
  const first = owners[0];
  const now = new Date("2026-12-24T12:00:00Z");
  await transaction(async (tx) => {
    const { day } = await geminiQuota(tx, first, now);
    await tx.run(
      "UPDATE rate_limits SET slot=?,count=299 WHERE key='gemini-free/project-day'",
      [day],
    );
    await tx.run("INSERT INTO ai_usage VALUES(?,?,?,?,?)", [
      randomUUID(), first, dayIST(now), 599_200, "gemini",
    ]);
  });
  expect(await attempt(first, now, 801)).toBe(false);
  expect(await attempt(first, now, 800)).toBe(true);
  const following = new Date(now.getTime() + 60_000);
  expect(await attempt(owners[1], following, 1)).toBe(false);
  expect((await status(owners[1], following)).remaining).toMatchObject({
    requestsPerDay: 0, tokensPerDay: 0,
  });
});
