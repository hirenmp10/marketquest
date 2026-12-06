"use client";

import { useEffect, useState } from "react";
import {
  expiredLink,
  getAuth,
  isRecoverySession,
  startGoogleSignIn,
} from "./auth";
import { Eye, EyeOff, MailCheck } from "lucide-react";

type Action =
  "Sign in" | "Create account" | "Recover password" | "Set new password";

const headings: Record<Action, string> = {
  "Sign in": "Sign in",
  "Create account": "Create your account",
  "Recover password": "Reset your password",
  "Set new password": "Set your new password",
};

export default function AuthPanel({
  onDone,
  changePassword = false,
}: {
  onDone: () => void | Promise<void>;
  changePassword?: boolean;
}) {
  const [action, setAction] = useState<Action>(
    changePassword ? "Set new password" : "Sign in",
  );
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [adult, setAdult] = useState(false);
  const [email, setEmail] = useState("");
  const [revealed, setRevealed] = useState(false);
  const [confirmationEmail, setConfirmationEmail] = useState("");
  const [nextResend, setNextResend] = useState(0);
  const [clock, setClock] = useState(0);
  const remaining = Math.max(0, Math.ceil((nextResend - clock) / 1000));
  const googleEnabled = process.env.NEXT_PUBLIC_GOOGLE_ENABLED === "true";

  useEffect(() => {
    let mounted = true;
    if (!changePassword && expiredLink) {
      queueMicrotask(() => {
        if (!mounted) return;
        if (expiredLink === "recovery") setAction("Recover password");
        setMessage(
          expiredLink === "recovery"
            ? "This reset link has expired or was already used. Request a new one."
            : "This confirmation link has expired or was already used. Sign in to check your account or resend confirmation.",
        );
      });
    }
    void isRecoverySession()
      .then((active) => {
        if (!mounted) return;
        if (active) setAction("Set new password");
        else if (!changePassword && location.hash.includes("type=recovery")) {
          setAction("Recover password");
          setMessage("This reset link is invalid. Request a new one.");
          history.replaceState(null, "", location.pathname + location.search);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [changePassword]);

  useEffect(() => {
    if (!remaining) return;
    const timer = window.setInterval(() => setClock(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [remaining]);

  function waitToResend(seconds: number) {
    const now = Date.now();
    setClock(now);
    setNextResend(now + seconds * 1000);
  }

  function switchTo(next: Action) {
    setMessage("");
    setAction(next);
    setRevealed(false);
  }

  async function resend() {
    if (busy || remaining || !confirmationEmail) return;
    setBusy(true);
    try {
      const auth = await getAuth();
      if (!auth) throw new Error("Missing authentication configuration");
      const { error } = await auth.auth.resend({
        type: "signup",
        email: confirmationEmail,
        options: { emailRedirectTo: location.origin },
      });
      if (error) {
        const seconds = Number(error.message.match(/(\d+) seconds?/i)?.[1]);
        if (seconds > 0) waitToResend(seconds);
        setMessage(error.message);
      } else {
        waitToResend(60);
        setMessage(
          "Confirmation email requested again. Check your inbox and spam folder.",
        );
      }
    } catch {
      setMessage("Couldn’t reach the sign-in service. Try again.");
    } finally {
      setBusy(false);
    }
  }

  if (confirmationEmail && action === "Create account") {
    return (
      <div className="confirmation-panel">
        <MailCheck size={30} aria-hidden="true" />
        <h1>Check your email</h1>
        <p>
          Open the confirmation link sent to{" "}
          <strong>{confirmationEmail}</strong>, then sign in.
        </p>
        <button
          className="primary"
          type="button"
          onClick={() => switchTo("Sign in")}
        >
          Back to sign in
        </button>
        <button type="button" disabled={busy || remaining > 0} onClick={resend}>
          {remaining ? "Resend in " + remaining + "s" : "Resend confirmation"}
        </button>
        {message && <p role="status">{message}</p>}
      </div>
    );
  }

  return (
    <>
      {!changePassword && <h1>{headings[action]}</h1>}
      {action === "Create account" && (
        <p>If you are under 18, ask a parent or legal guardian to arrange a private learning account through the MarketQuest operator.</p>
      )}
      <form
        className="form"
        method="post"
        onSubmit={async (event) => {
          event.preventDefault();
          if (busy || (action === "Create account" && !adult)) return;
          const form = new FormData(event.currentTarget);
          const password = String(form.get("password") ?? "");
          const address = String(form.get("email") ?? "").trim();
          if (action !== "Set new password") setEmail(address);
          setBusy(true);
          setMessage("");
          try {
            const auth = await getAuth();
            if (!auth) throw new Error("Missing authentication configuration");
            const result =
              action === "Sign in"
                ? await auth.auth.signInWithPassword({
                    email: address,
                    password,
                  })
                : action === "Create account"
                  ? await auth.auth.signUp({
                      email: address,
                      password,
                      options: { emailRedirectTo: location.origin },
                    })
                  : action === "Recover password"
                    ? await auth.auth.resetPasswordForEmail(address, {
                        redirectTo: location.origin + "/profile",
                      })
                    : await auth.auth.updateUser({ password });
            if (result.error) {
              if (result.error.code === "email_not_confirmed")
                setConfirmationEmail(address);
              const seconds = Number(
                result.error.message.match(/(\d+) seconds?/i)?.[1],
              );
              if (action === "Create account" && seconds > 0) {
                setConfirmationEmail(address);
                waitToResend(seconds);
              }
              setMessage(
                result.error.code === "email_not_confirmed"
                  ? "Confirm your email using the link in your inbox before signing in."
                  : result.error.code === "invalid_credentials"
                    ? "That email and password didn’t match. Try again or reset your password."
                    : result.error.message,
              );
            } else if (action === "Sign in" || action === "Set new password") {
              await onDone();
            } else if (action === "Create account") {
              setConfirmationEmail(address);
              waitToResend(60);
            } else {
              setMessage(
                "If an account exists for this email, check your inbox for a reset link.",
              );
            }
          } catch {
            setMessage("Couldn’t reach the sign-in service. Try again.");
          } finally {
            setBusy(false);
          }
        }}
      >
        {action !== "Set new password" && (
          <label>
            Email
            <input
              type="email"
              name="email"
              autoComplete="username"
              required
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                setConfirmationEmail("");
              }}
            />
          </label>
        )}
        {action !== "Recover password" && (
          <div className="password-field">
            <label htmlFor="account-password">
              {action === "Set new password" ? "New password" : "Password"}
            </label>
            <div className="password-input">
              <input
                id="account-password"
                key={action}
                type={revealed ? "text" : "password"}
                name="password"
                required
                minLength={action === "Sign in" ? undefined : 8}
                autoComplete={
                  action === "Sign in" ? "current-password" : "new-password"
                }
              />
              <button
                type="button"
                aria-label={revealed ? "Hide password" : "Show password"}
                onClick={() => setRevealed(!revealed)}
              >
                {revealed ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>
        )}
        {(action === "Create account" ||
          (action === "Sign in" && googleEnabled)) && (
          <label className="check">
            <input
              type="checkbox"
              checked={adult}
              required={action === "Create account"}
              onChange={(event) => setAdult(event.target.checked)}
            />
            I am 18 or older and consent to storing my learning account.
          </label>
        )}
        <button className="primary" disabled={busy}>
          {busy
            ? "Please wait…"
            : action === "Recover password"
              ? "Send reset link"
              : action}
        </button>
        {action === "Sign in" && googleEnabled && (
          <button
            type="button"
            disabled={!adult || busy}
            onClick={async () => {
              try {
                if (!adult || busy) return;
                const result = await startGoogleSignIn();
                if (result.error) setMessage(result.error.message);
              } catch {
                setMessage("Couldn’t reach Google sign-in. Try again.");
              }
            }}
          >
            Continue with Google
          </button>
        )}
        {message && <p role="status">{message}</p>}
        {confirmationEmail && action === "Sign in" && message && (
          <button
            type="button"
            disabled={busy || remaining > 0}
            onClick={resend}
          >
            {remaining ? "Resend in " + remaining + "s" : "Resend confirmation"}
          </button>
        )}
      </form>
      <div className="signin-actions">
        {action === "Sign in" ? (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={() => switchTo("Create account")}
            >
              Create account
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => switchTo("Recover password")}
            >
              Forgot password?
            </button>
          </>
        ) : (
          action !== "Set new password" && (
            <button
              type="button"
              disabled={busy}
              onClick={() => switchTo("Sign in")}
            >
              Back to sign in
            </button>
          )
        )}
      </div>
    </>
  );
}
