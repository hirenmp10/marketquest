import { expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { hostedAccount, isAdmin } from "../lib/identity";
const auth = vi.hoisted(() => ({ getUser: vi.fn() }));
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ auth }) }));
it("requires a verified hosted user and ignores guest cookies and claimed browser roles", async () => {
  vi.stubEnv("APP_MODE", "hosted");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://fixture.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "test-only");
  vi.stubEnv("ADMIN_USER_IDS", "admin-fixture");
  try {
    const req = (token?: string) =>
      new NextRequest("https://example.test/api/game", {
        headers: {
          cookie: "mq_session=local-fixture",
          "x-role": "admin",
          ...(token ? { authorization: "Bearer " + token } : {}),
        },
      });
    await expect(hostedAccount(req())).rejects.toThrow("Sign in");
    auth.getUser.mockResolvedValueOnce({ error: null, data: { user: null } });
    await expect(hostedAccount(req("expired"))).rejects.toThrow("expired");
    auth.getUser.mockResolvedValueOnce({
      error: { status: 503, name: "AuthRetryableFetchError" },
      data: { user: null },
    });
    await expect(hostedAccount(req("try-later"))).rejects.toMatchObject({
      status: 503,
    });

    auth.getUser.mockResolvedValueOnce({
      error: null,
      data: { user: { id: "learner-fixture" } },
    });
    expect(await hostedAccount(req("verified-fixture"))).toEqual({ id: "learner-fixture", privateLearning: null });
    expect(auth.getUser).toHaveBeenCalledWith("verified-fixture");
    expect(isAdmin("learner-fixture")).toBe(false);
    expect(isAdmin("admin-fixture")).toBe(true);
  } finally {
    vi.unstubAllEnvs();
  }
});
