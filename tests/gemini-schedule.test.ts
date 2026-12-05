import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { transaction } from "../lib/db";
import { identify } from "../lib/identity";
import { prepareDaily } from "../lib/daily";
import { runSchedule } from "../lib/notifications";

const gemini = vi.hoisted(() => ({ generate: vi.fn(), pending: Symbol("generation pending") }));
vi.mock("../lib/ai", () => ({
  aiConfiguration: () => ({ tier: "gemini-free" }),
  configuredProvider: () => gemini,
  boundedCall: () => gemini.generate(),
  generationPending: gemini.pending,
}));

let owner: string;
beforeAll(async () => {
  vi.stubEnv("APP_MODE", "local");
  vi.stubEnv("MQ_DATA_DIR", mkdtempSync(join(tmpdir(), "mq-gemini-schedule-")));
  owner = await transaction(async (tx) => {
    const learner = await identify(tx, null, undefined, true);
    await tx.run("UPDATE profiles SET adult=1,onboarded=1 WHERE id=?", [learner.id]);
    return learner.id;
  });
});
afterAll(() => vi.unstubAllEnvs());

it("prepares daily plans from the curriculum while Gemini is down or over quota", async () => {
  const firstDay = new Date("2026-12-10T13:00:00Z");
  gemini.generate.mockResolvedValue(null); // Bounded provider fallback, including provider HTTP 429.
  const first = await runSchedule(firstDay, null);
  expect(first).toMatchObject({ prepared: 1, failed: 0 });
  expect(gemini.generate).not.toHaveBeenCalled();

  const fallback = await prepareDaily(owner, firstDay, true, true);
  expect(fallback.source).toBe("Offline curriculum studio");
  expect(fallback.questions.length).toBeGreaterThan(1);
  expect(gemini.generate).toHaveBeenCalledOnce();
  expect(await prepareDaily(owner, firstDay, true, true)).toEqual(fallback);
  expect(gemini.generate).toHaveBeenCalledOnce();

  const nextDay = new Date("2026-12-11T13:00:00Z");
  expect(await runSchedule(nextDay, null)).toMatchObject({ prepared: 1, failed: 0 });
  expect(await runSchedule(nextDay, null)).toMatchObject({ prepared: 0, failed: 0 });
  expect(gemini.generate).toHaveBeenCalledOnce();
});

it("keeps the draft unstarted when another device is generating the same session", async () => {
  const date = new Date("2026-12-12T13:00:00Z");
  gemini.generate.mockResolvedValueOnce(gemini.pending);
  await expect(prepareDaily(owner, date, true, true)).rejects.toMatchObject({ status: 409 });
  const [saved] = await transaction((tx) => tx.rows<{ opened: number }>(
    "SELECT opened FROM daily_sessions WHERE owner=? AND day=?",
    [owner, "2026-12-12"],
  ));
  expect(saved.opened).toBe(0);
  expect((await prepareDaily(owner, date, true, true)).source).toBe("Offline curriculum studio");
});
