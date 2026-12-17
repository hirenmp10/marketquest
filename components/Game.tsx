"use client";
import { captureInvitation } from "./invitation";
import { readOnboarding } from "@/lib/onboarding";
import { independentGameResults } from "@/lib/game-operations";
import { useLearningReminders } from "./useLearningReminders";
import {
  useRef,
  useState,
  useEffect,
  useCallback,
  lazy,
  Suspense,
} from "react";
import {
  Compass,
  LayoutDashboard,
  Map,
  ChartCandlestick,
  Bell,
  Command as CommandIcon,
  X,
  Check,
  MessageSquare,
  Ellipsis,
} from "lucide-react";
import { Context, type Command } from "./shared";
import { parentSection, pathFor, primarySections, sectionPages, titles, views, type View } from "./navigation";
import type { State } from "@/lib/state";
import Link from "next/link";
import {
  completeEmailSignIn,
  getAuth,
  getWorkspaceAuth,
  GoogleSignInError,
  hasAuthConfig,
  isRecoverySession,
  openedRecoveryLink,
  openedGoogleReturn,
} from "./auth";
import Home from "./Home";
import AuthPanel from "./AuthPanel";
import InstallGuide from "./InstallGuide";
const loadAcademy = () => import("./Academy");
const loadExchange = () => import("./Exchange");
const loadMore = () => import("./More");
const Help = lazy(() => import("./Help"));
const PrivacyNotice = lazy(() => import("./PrivacyNotice"));
const ContextualGuide = lazy(() => import("./ContextualGuide"));
const Onboarding = lazy(() => import("./Onboarding"));
const Academy = lazy(loadAcademy),
  Exchange = lazy(loadExchange),
  More = lazy(loadMore);
const navIcons = { home: LayoutDashboard, learn: Map, market: ChartCandlestick, mentor: MessageSquare, more: Ellipsis };
async function request(
  op: string,
  data?: unknown,
  previewKey?: string,
  hosted = false,
) {
  const auth = hosted ? await getWorkspaceAuth() : null;
  const authResult = await auth?.auth.getSession();
  if (
    authResult?.error &&
    (authResult.error.name === "AuthRetryableFetchError" ||
      (authResult.error.status ?? 0) >= 500 ||
      authResult.error.status === 429)
  )
    throw new Error("Authentication service unavailable");
  const session = authResult?.data.session;
  if (hosted && !session) return { code: "sign_in_required" };
  const res = await fetch("/api/game", {
    method: "POST",
    credentials: "same-origin",
    cache: "no-store",
    ...(op === "state" ? { signal: AbortSignal.timeout(15000) } : {}),
    headers: {
      "Content-Type": "application/json",
      ...(window.top !== window.self ? { "x-marketquest-embedded": "1" } : {}),
      ...(previewKey ? { "x-marketquest-preview-key": previewKey } : {}),
      ...(session ? { Authorization: "Bearer " + session.access_token } : {}),
    },
    body: JSON.stringify({
      op,
      data,
      resultOnly: independentGameResults.has(op) || undefined,
    }),
  });
  if (!res.headers.get("content-type")?.includes("application/json"))
    throw new Error(
      "The server returned an unreadable response (HTTP " + res.status + ").",
    );
  const result = await res.json();
  if (hosted && res.status === 401 && !result.code)
    result.code = "sign_in_required";
  return result;
}
type InstallPrompt = Event & {
  prompt(): Promise<{ outcome: "accepted" | "dismissed" }>;
};

function applyTheme(theme: string) {
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute(
    "content",
    theme === "light" ? "#eff4f2" : "#0b1014",
  );
}

export default function Game({
  initial,
  hosted,
}: {
  initial: View;
  hosted: boolean;
}) {
  const [v, setView] = useState(initial),
    [s, setState] = useState<State | null>(null),
    [error, setError] = useState(""),
    [signInRequired, setSignInRequired] = useState(false),
    [checkingSession, setCheckingSession] = useState(hosted && hasAuthConfig),
    [keyRequired, setKeyRequired] = useState(false),
    [toast, setToast] = useState(""),
    [busy, setBusy] = useState(false),
    [offline, setOffline] = useState(false),
    [theme, setTheme] = useState("dark");
  const [installPrompt, setInstallPrompt] = useState<InstallPrompt | null>(
    null,
  );
  const [standalone, setStandalone] = useState(false);
  useEffect(() => {
    const display = window.matchMedia("(display-mode: standalone)");
    const update = () =>
      setStandalone(
        display.matches ||
          (navigator as Navigator & { standalone?: boolean }).standalone ===
            true,
      );
    const capture = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPrompt);
    };
    const complete = () => {
      setInstallPrompt(null);
    };
    window.addEventListener("beforeinstallprompt", capture);
    window.addEventListener("appinstalled", complete);
    display.addEventListener("change", update);
    queueMicrotask(update);
    return () => {
      window.removeEventListener("beforeinstallprompt", capture);
      window.removeEventListener("appinstalled", complete);
      display.removeEventListener("change", update);
    };
  }, []);
  async function installApp() {
    if (!installPrompt) return;
    setInstallPrompt(null);
    try {
      const result = await installPrompt.prompt();
      if (result.outcome === "accepted")
        setToast("Open MarketQuest from the new app icon.");
    } catch {
      setToast("Use the browser’s install option to add MarketQuest.");
    }
  }
  const authGeneration = useRef(0);
  const signInFeedback = useRef(openedGoogleReturn ? "Signed in with Google." : "");
  const initialRequest = useRef<Promise<
    Awaited<ReturnType<typeof request>>
  > | null>(null);
  const clearWorkspace = useCallback(() => {
    authGeneration.current++;
    initialRequest.current = null;
    setState(null);
    setSignInRequired(true);
    setCheckingSession(false);
    setError("");
    setToast("");
  }, []);
  const start = useCallback(
    (key?: string) => {
      const generation = authGeneration.current;
      if (hosted) setCheckingSession(true);
      const pendingRequest = (initialRequest.current ??= (async () => {
        const response = await request("state", undefined, key, hosted);
        if (key && response.code === "preview_key_required")
          return {
            ...response,
            error:
              "That preview key was not accepted. Check the key and try again.",
          };
        if (key && response.state) {
          // Confirm that this browser retained the HttpOnly session cookie.
          const resumed = await request("state");
          if (resumed.code === "preview_key_required")
            return {
              error:
                "The browser could not save the preview session cookie. Allow cookies for this preview and retry.",
              code: resumed.code,
            };
          return resumed;
        }
        return response;
      })().finally(() => {
        if (initialRequest.current === pendingRequest)
          initialRequest.current = null;
      }));
      return pendingRequest
        .then((r) => {
          if (generation !== authGeneration.current) return;
          if (r.code === "sign_in_required" || r.code === "admission_required") {
            clearWorkspace();
            if (r.code === "admission_required") setToast(r.error);
            return;
          }
          setKeyRequired(r.code === "preview_key_required");
          setSignInRequired(r.code === "sign_in_required");
          if (r.state) {
            setState(r.state);
            if (signInFeedback.current) {
              setToast(signInFeedback.current);
              signInFeedback.current = "";
            }
          }
          setError(
            r.state || r.code === "sign_in_required"
              ? ""
              : r.error || "Unable to open workspace",
          );
        })
        .catch((reason: unknown) => {
          if (generation !== authGeneration.current) return;
          signInFeedback.current = "";
          setError(
            reason instanceof GoogleSignInError ||
              (reason instanceof Error && reason.message.includes("HTTP"))
              ? reason.message
              : "The workspace did not respond. Check your connection and retry.",
          );
        })
        .finally(() => {
          if (generation === authGeneration.current) setCheckingSession(false);
        });
    },
    [hosted, clearWorkspace],
  );
  useEffect(() => {
    if (!hosted) return;
    let active = true;
    let unsubscribe: (() => void) | undefined;
    let owner: string | undefined;
    void getAuth()
      .then((auth) => {
        if (!auth || !active) return;
        const { data } = auth.auth.onAuthStateChange((event, session) => {
          if (event === "SIGNED_OUT") {
            const wasSignedIn = Boolean(owner);
            owner = undefined;
            signInFeedback.current = "";
            clearWorkspace();
            setView("home");
            window.history.replaceState(window.history.state, "", "/");
            if (wasSignedIn) setToast("Signed out on this device.");
          } else if (session) {
            const changedOwner = owner && owner !== session.user.id;
            owner = session.user.id;
            if (changedOwner) {
              clearWorkspace();
              setTimeout(() => {
                if (active) void start();
              }, 0);
            }
          }
        });
        unsubscribe = () => data.subscription.unsubscribe();
      })
      .catch(() => {});
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [hosted, clearWorkspace, start]);
  useEffect(() => {
    if (!hosted && initial !== "home") {
      const load =
        initial === "learn"
          ? loadAcademy
          : initial === "market" || initial === "portfolio"
            ? loadExchange
            : loadMore;
      void load().catch(() => {});
    }
    if (!hosted || !openedRecoveryLink) queueMicrotask(() => void start());
    else
      void isRecoverySession()
        .then((recovery) => {
          if (!recovery) start();
          else setCheckingSession(false);
        })
        .catch(() => start());
    let t = "dark";
    try {
      if (localStorage.getItem("mq-theme") === "light") t = "light";
    } catch {
      /* Embedded storage can be restricted. */
    }
    applyTheme(t);
    queueMicrotask(() => setTheme(t));
    captureInvitation();
    const pop = () => {
      const p = location.pathname.split("/")[1] || "home";
      if (views.includes(p as View)) setView(p as View);
    };
    const update = () => setOffline(!navigator.onLine);
    queueMicrotask(update);
    window.addEventListener("popstate", pop);
    window.addEventListener("offline", update);
    window.addEventListener("online", update);
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production")
      navigator.serviceWorker
        .register("/sw.js", { updateViaCache: "none" })
        .catch(() => {});
    return () => {
      window.removeEventListener("popstate", pop);
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, [hosted, initial, start]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 4800);
    return () => clearTimeout(timer);
  }, [toast]);
  const go = useCallback((p: View) => {
    setView(p);
    const path = pathFor(p);
    if (location.pathname !== path) history.pushState(null, "", path);
    window.scrollTo(0, 0);
  }, []);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const pending = useRef(0);
  const cmd: Command = (op, data) => {
    pending.current++;
    setBusy(true);
    const generation = authGeneration.current;
    const run = queue.current.then(async () => {
      try {
        if (generation !== authGeneration.current) return null;
        const response = await request(op, data, undefined, hosted);
        if (generation !== authGeneration.current) return null;
        if (response.code === "sign_in_required" || response.code === "admission_required") {
          clearWorkspace();
          if (response.code === "admission_required") setToast(response.error);
          return null;
        }
        if (response.error) {
          setToast(response.error);
          return null;
        }
        if (response.state) setState(response.state);
        return { result: response.result };
      } catch {
        setToast("Connection interrupted. Refresh before retrying.");
        return null;
      } finally {
        pending.current--;
        if (!pending.current) setBusy(false);
      }
    });
    queue.current = run;
    return run;
  };
  useLearningReminders(s, cmd);
  const toggle = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    applyTheme(next);
    try {
      localStorage.setItem("mq-theme", next);
    } catch {
      /* Theme still applies in this tab. */
    }
  };
  const section = parentSection(v);
  const tabs = section === "learn" || section === "market" ? sectionPages[section] : [];
  const navigate = (event: React.MouseEvent<HTMLAnchorElement>, destination: View) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    go(destination);
  };
  const primaryLinks = () => primarySections.map(([destination, name]) => {
    const Icon = navIcons[destination];
    const active = section === destination;
    return (
      <a key={destination} href={pathFor(destination)}
        className={"navitem" + (active ? " active" : "")}
        aria-current={active ? (destination === v ? "page" : "location") : undefined}
        data-tour-nav={destination}
        data-tour-anchor={"primary-" + destination}
        onClick={(event) => navigate(event, destination)}>
        <Icon size={18} aria-hidden="true" /><span>{name}</span>{active && <i />}
      </a>
    );
  });
  const progress = readOnboarding(s?.profile.preferences.onboarding);
  if (s && progress?.status === "active" && progress.step < 2) {
    return (
      <main id="main" className="intro-screen">
        <Context.Provider value={{ s, go, cmd, notify: setToast, busy, message: toast, standalone, installApp: installPrompt ? installApp : undefined }}>
          <Suspense fallback={<p role="status">Opening your introduction…</p>}>
            <Onboarding view={v} />
          </Suspense>
          {toast && <p role="status">{toast}</p>}
        </Context.Provider>
      </main>
    );
  }
  if (hosted && hasAuthConfig && !s && (initial === "help" || initial === "legal")) {
    return (
      <main id="main" className="public-guide">
        <Link href="/">Back to sign in</Link>
        <Suspense>{initial === "help" ? <Help /> : <PrivacyNotice />}</Suspense>
      </main>
    );
  }
  if (hosted && hasAuthConfig && !s) {
    return (
      <main className="signin-page">
        <section className="signin-intro" aria-labelledby="welcome-title">
          <div className="signin-intro-copy">
            <h2 id="welcome-title">
              Get better
              <br />
              with money.
            </h2>
            <p>
              Learn one skill, try it in a fictional market, and come back
              tomorrow for a new challenge.
            </p>
          </div>
          <div className="signin-island" aria-hidden="true" />
        </section>
        <section className="signin-card" aria-label="MarketQuest account">
          <div className="brand">
            <span className="brandmark">
              <Compass size={27} strokeWidth={2.2} />
            </span>
            <span>
              Market<span>Quest</span>
            </span>
          </div>
          <div className="signin-session">
            <div
              className={checkingSession ? "signin-form-pending" : undefined}
              inert={checkingSession}
            >
              <AuthPanel
                onDone={() => {
                  completeEmailSignIn();
                  signInFeedback.current = "Signed in.";
                  setSignInRequired(false);
                  setError("");
                  return start();
                }}
              />
            </div>
            {checkingSession && (
              <p className="signin-session-status" role="status">
                {openedGoogleReturn ? "Completing Google sign-in…" : "Checking your session…"}
              </p>
            )}
          </div>
          <div className="signin-actions">
            <Link className="quiet" href="/help">Help & User Guide</Link>
            <Link className="quiet" href="/legal">Terms &amp; privacy</Link>
          </div>
          {!standalone && <InstallGuide standalone={false} install={installPrompt ? installApp : undefined} />}
          {toast && <p role="status">{toast}</p>}
          {!signInRequired && error && (
            <div className="signin-retry">
              <p role="alert">{error}</p>
              <button type="button" onClick={() => start()}>
                Retry connection
              </button>
            </div>
          )}
        </section>
      </main>
    );
  }
  return (
    <div className="shell">
      <a className="skip" href="#main">Skip to content</a>
      <aside className="rail">
        <div className="brand">
          <span className="brandmark"><Compass size={27} strokeWidth={2.2} /></span>
          <span>Market<span>Quest</span></span>
        </div>
        <nav className="railnav" aria-label="Workspace navigation">{primaryLinks()}</nav>
      </aside>
      <div className="mainwrap">
        <header className={"topbar"+(section==="market"?" market-bar":"")}>
          <div className="crumb"><b>{titles[v]}</b></div>
          {section==="market" && <small className="fictional-label">Fictional market · Virtual ₹</small>}
          <div className="topactions">
            <span className="mode">
              <i />
              {s?.mode === "hosted" ? "Learning workspace" : "Demo workspace"}
            </span>
            <button
              className="iconbtn"
              aria-label="Notifications"
              onClick={() => go("notices")}
            >
              <Bell size={18} />
            </button>
          </div>
        </header>
        <main id="main" tabIndex={-1}>
          {s?.reconciling && <p role="status">Virtual orders are reconciling. Balances are provisional. <button className="textlink" disabled={busy} onClick={()=>void cmd("state")}>Continue reconciliation</button></p>}
          {s && tabs.length > 0 && (
            <nav className="section-tabs" aria-label={section === "learn" ? "Inside Learn" : "Inside Market"}>
              {tabs.map(([destination, name]) => (
                <a key={destination} href={pathFor(destination)} aria-current={v === destination ? "page" : undefined}
                  onClick={(event) => navigate(event, destination)}>{name}</a>
              ))}
            </nav>
          )}
          {offline && (
            <p className="notice">
              Offline · <a href="/offline.html">Read the saved field guide</a>
            </p>
          )}
          {s ? (
            <Context.Provider value={{ s, go, cmd, notify: setToast, busy, message: toast, standalone, installApp: installPrompt ? installApp : undefined }}>
              <Suspense
                fallback={
                  <div
                    className="route-skeleton"
                    role="status"
                    aria-label={"Opening " + titles[v]}
                  >
                    <div />
                    <div />
                    <div />
                  </div>
                }
              >
                <ContextualGuide view={v} hasWelcomeTour={progress?.status === "active"}>
                {v === "home" ? (
                  <Home />
                ) : v === "learn" ? (
                  <Academy />
                ) : ["market", "portfolio"].includes(v) ? (
                  <Exchange key={v} portfolio={v === "portfolio"} />
                ) : (
                  <More key={v} view={v} toggleTheme={toggle} theme={theme} />
                )}
                </ContextualGuide>
              </Suspense>
              {progress?.status === "active" && (
                <Suspense><Onboarding view={v} /></Suspense>
              )}
            </Context.Provider>
          ) : error ? (
            <div className="access">
              <h1>Open your workspace</h1>
              <p>{error}</p>
              {keyRequired ? (
                <form
                  className="form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const form = event.currentTarget;
                    const key = String(
                      new FormData(form).get("key") || "",
                    ).trim();
                    form.reset();
                    start(key);
                  }}
                >
                  <label>
                    Workspace preview key
                    <input
                      name="key"
                      type="password"
                      autoComplete="off"
                      required
                    />
                  </label>
                  <button className="primary">Open adventure</button>
                </form>
              ) : (
                <>
                  <button onClick={() => start()}>Retry connection</button>
                </>
              )}
            </div>
          ) : (
            <div className="loading" role="status">
              <Compass /> Opening your adventure…
              <a className="startup-reload" href="">
                Taking a while? Reload the page
              </a>
              <noscript>Enable JavaScript to open your adventure.</noscript>
            </div>
          )}
        </main>
        <footer className="pagefoot">
          <span>
            <CommandIcon size={13} /> MarketQuest
          </span>
          <span>Learn. Practice. Grow.</span>
        </footer>
      </div>
      <nav aria-label="Mobile navigation" className="bottomnav">{primaryLinks()}</nav>
      {toast && (
        <div className="toast" role="status">
          <Check size={16} />
          {toast}
          <button aria-label="Dismiss message" onClick={() => setToast("")}>
            <X size={15} />
          </button>
        </div>
      )}
    </div>
  );
}
