import { afterEach, expect, it, vi } from "vitest";

const fake = vi.hoisted(() => ({
  createClient: vi.fn(),
  signInWithOAuth: vi.fn(),
}));
vi.mock("@supabase/supabase-js", () => ({ createClient: fake.createClient }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
  vi.clearAllMocks();
});

it("starts Google with PKCE and a same-origin callback while leaving email links implicit", async () => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://fixture.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "fixture");
  const location = new URL("https://marketquest.example/profile");
  vi.stubGlobal("window", { location });
  vi.stubGlobal("location", location);
  fake.createClient.mockReturnValue({
    auth: { signInWithOAuth: fake.signInWithOAuth },
  });
  fake.signInWithOAuth.mockResolvedValue({ error: null });
  const { getAuth, startGoogleSignIn } = await import("../components/auth");
  await getAuth();
  await startGoogleSignIn();
  expect(fake.createClient).toHaveBeenNthCalledWith(
    1,
    "https://fixture.supabase.co",
    "fixture",
    { auth: { flowType: "implicit" } },
  );
  expect(fake.createClient).toHaveBeenNthCalledWith(
    2,
    "https://fixture.supabase.co",
    "fixture",
    {
      auth: {
        flowType: "pkce",
        autoRefreshToken: false,
        detectSessionInUrl: false,
        skipAutoInitialize: true,
      },
    },
  );
  expect(fake.signInWithOAuth).toHaveBeenCalledWith({
    provider: "google",
    options: { redirectTo: "https://marketquest.example/?oauth=google" },
  });
});

it("uses PKCE on a Google code callback without converting regular recovery", async () => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://fixture.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "fixture");
  vi.stubGlobal("window", {
    location: new URL(
      "https://marketquest.example/?oauth=google&code=fixture-code",
    ),
  });
  const { getAuth } = await import("../components/auth");
  await getAuth();
  expect(fake.createClient).toHaveBeenCalledWith(
    "https://fixture.supabase.co",
    "fixture",
    { auth: { flowType: "pkce" } },
  );
});
