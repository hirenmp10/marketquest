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

function googleReturn(search: string) {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://fixture.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "fixture");
  const location = new URL("https://marketquest.example/" + search);
  const replaceState = vi.fn();
  const exchangeCodeForSession = vi.fn();
  const auth = { exchangeCodeForSession, initialize: vi.fn().mockResolvedValue({ error: null }) };
  vi.stubGlobal("window", {
    location,
    history: { state: { fixture: true }, replaceState },
  });
  fake.createClient.mockReturnValue({ auth });
  return { auth, replaceState, exchangeCodeForSession };
}

it("makes concurrent workspace callers wait for a single explicit Google exchange", async () => {
  const { auth, exchangeCodeForSession, replaceState } = googleReturn(
    "?oauth=google&code=fixture-code&campaign=pilot",
  );
  let finish!: () => void;
  exchangeCodeForSession.mockReturnValue(new Promise((resolve) => {
    finish = () => resolve({ data: { session: { user: { id: "linked" } } }, error: null });
  }));
  const { getWorkspaceAuth } = await import("../components/auth");
  const opened = vi.fn();
  const first = getWorkspaceAuth().then(opened);
  const second = getWorkspaceAuth().then(opened);
  await vi.waitFor(() => expect(exchangeCodeForSession).toHaveBeenCalledWith("fixture-code"));
  expect(opened).not.toHaveBeenCalled();
  expect(auth.initialize).not.toHaveBeenCalled();
  expect(fake.createClient).toHaveBeenCalledWith(
    "https://fixture.supabase.co",
    "fixture",
    { auth: { flowType: "pkce", detectSessionInUrl: false, skipAutoInitialize: true } },
  );
  finish();
  await Promise.all([first, second]);
  expect(exchangeCodeForSession).toHaveBeenCalledTimes(1);
  expect(opened).toHaveBeenCalledTimes(2);
  expect(replaceState).toHaveBeenCalledWith({ fixture: true }, "", "https://marketquest.example/?campaign=pilot");
});

it.each(["?oauth=google&code=bad-code", "?oauth=google#error=access_denied", "?oauth=google"])(
  "does not let a failed Google return open the stored workspace (%s)",
  async (search) => {
    const { auth, exchangeCodeForSession, replaceState } = googleReturn(search);
    exchangeCodeForSession.mockResolvedValue({ data: { session: null }, error: new Error("Rejected") });
    const { completeEmailSignIn, getWorkspaceAuth, GoogleSignInError } = await import("../components/auth");
    await expect(getWorkspaceAuth()).rejects.toBeInstanceOf(GoogleSignInError);
    expect(replaceState).toHaveBeenCalledWith({ fixture: true }, "", search.includes("access_denied") ? "https://marketquest.example/?oauth=google&google_status=cancelled" : "https://marketquest.example/?oauth=google");
    expect(exchangeCodeForSession).toHaveBeenCalledTimes(search.includes("code=") ? 1 : 0);
    completeEmailSignIn();
    await expect(getWorkspaceAuth()).resolves.toEqual({ auth });
    expect(replaceState).toHaveBeenLastCalledWith({ fixture: true }, "", "https://marketquest.example/");
  },
);

it("shows a clear admission denial if Google returns to the site root without its callback marker", async () => {
  const { exchangeCodeForSession, replaceState } = googleReturn(
    "#error=access_denied&error_description=Registration%20is%20limited%20to%20approved%20learners.",
  );
  Object.assign(window, { sessionStorage: { getItem: () => String(Date.now()), removeItem: vi.fn() } });
  const { getWorkspaceAuth } = await import("../components/auth");
  await expect(getWorkspaceAuth()).rejects.toThrow("This Google account is not approved");
  expect(exchangeCodeForSession).not.toHaveBeenCalled();
  expect(replaceState).toHaveBeenCalledWith(
    { fixture: true }, "", "https://marketquest.example/?oauth=google&google_status=restricted",
  );
});
