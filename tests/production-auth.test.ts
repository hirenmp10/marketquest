import { afterEach, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";
import { hostedId } from "../lib/identity";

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

  await expect(hostedId(request("password"))).resolves.toBe(user.id);
  await expect(hostedId(request("oauth"))).rejects.toMatchObject({ status: 403 });
  await expect(hostedId(request("token_refresh"))).rejects.toMatchObject({ status: 403 });

  vi.stubEnv("NEXT_PUBLIC_GOOGLE_ENABLED", "true");
  await expect(hostedId(request("password"))).rejects.toMatchObject({ status: 403 });
});
