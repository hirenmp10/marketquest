import { afterEach, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";
import { hostedAccount } from "../lib/identity";
import { privacyNoticeVersion } from "../lib/privacy";

const auth = vi.hoisted(() => ({ getUser: vi.fn() }));
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({ auth }),
}));

afterEach(() => vi.unstubAllEnvs());

it("allows existing production password sessions and blocks OAuth until production admission is active", async () => {
  vi.stubEnv("APP_MODE", "hosted");
  vi.stubEnv("DATABASE_URL", "");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://vzdjnezimyxueawurdbc.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "auth-fixture");
  vi.stubEnv("NEXT_PUBLIC_GOOGLE_ENABLED", "false");
  const user = {
    id: "verified-fixture",
    app_metadata: { provider: "email", providers: ["email", "google"] },
  };
  auth.getUser.mockResolvedValue({ data: { user }, error: null });
  const request = (method: string) => {
    // The fixture mocks the provider verification. Only the claim branch is under test.
    const payload = Buffer.from(JSON.stringify({ amr: [{ method }] })).toString("base64url");
    return { headers: new Headers({ authorization: "Bearer fixture." + payload + ".fixture" }) } as NextRequest;
  };

  await expect(hostedAccount(request("password"))).resolves.toEqual({ id: user.id, privateLearning: "unverified" });
  await expect(hostedAccount(request("oauth"))).rejects.toMatchObject({ status: 403 });
  await expect(hostedAccount(request("token_refresh"))).rejects.toMatchObject({ status: 403 });

  vi.stubEnv("NEXT_PUBLIC_GOOGLE_ENABLED", "true");
  await expect(hostedAccount(request("password"))).rejects.toMatchObject({ status: 403 });
});

it("only honors operator-managed adult and guardian records", async () => {
  vi.stubEnv("APP_MODE", "hosted");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://vzdjnezimyxueawurdbc.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "auth-fixture");
  vi.stubEnv("NEXT_PUBLIC_GOOGLE_ENABLED", "false");
  const claims = Buffer.from(JSON.stringify({ amr: [{ method: "password" }] })).toString("base64url");
  const request = {
    headers: new Headers({ authorization: "Bearer fixture." + claims + ".fixture" }),
  } as NextRequest;
  const consent = {
    notice: privacyNoticeVersion,
    verifiedAt: "2026-01-07T00:00:00Z",
    consentedAt: "2026-01-07T00:05:00Z",
  };
  const fixture = (app_metadata: Record<string, unknown>) => ({
    data: { user: {
      id: "guardian-fixture",
      app_metadata,
      user_metadata: {
        marketquest_adult_verified_at: consent.verifiedAt,
        marketquest_guardian_consent: consent,
      },
    } },
    error: null,
  });
  auth.getUser.mockResolvedValueOnce(fixture({ provider: "email" }));
  await expect(hostedAccount(request)).resolves.toMatchObject({ privateLearning: "unverified" });
  auth.getUser.mockResolvedValueOnce(fixture({ marketquest_adult_verified_at: consent.verifiedAt }));
  await expect(hostedAccount(request)).resolves.toMatchObject({ privateLearning: null });
  auth.getUser.mockResolvedValueOnce(fixture({
    marketquest_adult_verified_at: consent.verifiedAt,
    marketquest_guardian_consent: consent,
  }));
  await expect(hostedAccount(request)).resolves.toMatchObject({ privateLearning: "guardian" });

  for (const invalid of [
    null,
    { ...consent, notice: "prior-notice" },
    { ...consent, revokedAt: "2026-01-08T00:00:00Z" },
    { ...consent, verifiedAt: "2099-01-08T00:00:00Z" },
  ]) {
    auth.getUser.mockResolvedValueOnce(fixture({ marketquest_guardian_consent: invalid }));
    await expect(hostedAccount(request)).rejects.toMatchObject({ status: 403 });
  }
});
