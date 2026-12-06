import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { digest, hostedAccount, identify } from "../lib/identity";
import { mode, type Tx } from "../lib/db";
import { PreviewKeyRequired, previewKeyMatches } from "../lib/preview";

const origin = "https://example-preview.test";
const key = "fixture-only-preview-key";
function request(headers: Record<string, string> = {}) {
  return new NextRequest(origin + "/api/game", {
    headers: { host: "example-preview.test", origin, ...headers },
  });
}
beforeEach(() => {
  vi.stubEnv("APP_MODE", "preview");
  vi.stubEnv("APP_ORIGIN", origin);
  vi.stubEnv("MQ_PREVIEW_KEY_SHA256", digest(key));
  vi.stubEnv("MQ_PREVIEW_BACKEND_HOSTS", "127.0.0.1:3000");
});
afterEach(() => vi.unstubAllEnvs());
it("checks exact browser origin and configured HTTP Host behind TLS termination", async () => {
  expect(await hostedAccount(request())).toBeNull();
  expect(await hostedAccount(request({ host: "127.0.0.1:3000" }))).toBeNull();
  const rejected: Record<string, string>[] = [
    { origin: "" },
    { origin: "null" },
    { origin: "http://example-preview.test" },
    { origin: origin + ".example" },
    {
      host: "example-preview.test.example",
      "x-forwarded-host": "example-preview.test",
    },
    { origin: "", forwarded: "proto=https;host=example-preview.test" },
  ];
  for (const headers of rejected)
    await expect(hostedAccount(request(headers))).rejects.toThrow("host or origin");
});
it("requires private configuration and keeps local and hosted deployment restrictions", async () => {
  expect(previewKeyMatches(null)).toBe(false);
  expect(previewKeyMatches("incorrect")).toBe(false);
  expect(previewKeyMatches(key)).toBe(true);
  vi.stubEnv("MQ_PREVIEW_KEY_SHA256", "");
  await expect(hostedAccount(request())).rejects.toThrow("configured");
  vi.stubEnv("VERCEL", "1");
  expect(mode).toThrow("hosted authentication");
  vi.stubEnv("VERCEL", "");
  vi.stubEnv("APP_MODE", "local");
  vi.stubEnv("NODE_ENV", "production");
  await expect(hostedAccount(request())).rejects.toThrow("loopback");
});
it("denies unrecognized sessions before any write and resumes an existing identity", async () => {
  const tx = {
    rows: vi.fn().mockResolvedValue([]),
    run: vi.fn(),
  } as unknown as Tx;
  await expect(identify(tx, null, "expired")).rejects.toBeInstanceOf(
    PreviewKeyRequired,
  );
  expect(tx.run).not.toHaveBeenCalled();
  vi.mocked(tx.rows)
    .mockResolvedValueOnce([{ owner: "existing-learner" }])
    .mockResolvedValueOnce([{ profile_exists: true, wallet_exists: true }]);
  expect(await identify(tx, null, "valid")).toEqual({ id: "existing-learner" });
  expect(tx.run).not.toHaveBeenCalled();
});
