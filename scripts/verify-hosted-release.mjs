import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { createClient } from "@supabase/supabase-js";

if (process.env.MQ_VERIFY_HOSTED_RELEASE === "1") {
  assert.equal(
    process.env.VERCEL,
    "1",
    "Run only on the explicitly opted-in hosted candidate build",
  );
  assert.equal(process.env.APP_MODE, "hosted");
  assert.notEqual(
    process.env.AI_PAID_CALLS_ENABLED,
    "true",
    "QA must never call paid AI",
  );
  assert.notEqual(
    process.env.EMAIL_ENABLED,
    "true",
    "QA must never send reminder email",
  );

  const authUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const origin = process.env.APP_ORIGIN;
  assert.ok(
    authUrl && anonKey && serviceKey && origin,
    "Hosted configuration is incomplete",
  );

  const options = { auth: { persistSession: false, autoRefreshToken: false } };
  const admin = createClient(authUrl, serviceKey, options);
  const endpoint = "http://127.0.0.1:3145";
  const server = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "--hostname",
      "127.0.0.1",
      "--port",
      "3145",
    ],
    { stdio: "ignore" },
  );
  const email = "marketquest-qa-" + randomUUID() + "@example.com";
  const password = randomBytes(24).toString("base64url");
  let userId;

  async function command(op, token, data, resultOnly = false) {
    const response = await fetch(endpoint + "/api/game", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: origin,
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      body: JSON.stringify({ op, data, resultOnly }),
      signal: AbortSignal.timeout(30000),
    });
    assert.equal(response.status, token ? 200 : 401, op + " HTTP status");
    return response.json();
  }

  async function independentSession() {
    const browserAuth = createClient(authUrl, anonKey, options);
    const { data, error } = await browserAuth.auth.signInWithPassword({
      email,
      password,
    });
    assert.ok(!error && data.session, "Temporary learner sign-in failed");
    return data.session.access_token;
  }

  try {
    let ready = false;
    for (let attempt = 0; attempt < 20; attempt++) {
      if (server.exitCode !== null) break;
      const response = await fetch(endpoint, {
        signal: AbortSignal.timeout(1500),
      }).catch(() => null);
      if (response?.ok) {
        ready = true;
        break;
      }
      await delay(500);
    }
    assert.ok(ready, "The built application failed to start");
    await command("state");

    // A reserved example.com identity stays private and never sends email.
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });
    userId = data.user?.id;
    assert.ok(!error && userId, "Unable to create isolated QA learner");
    const first = await independentSession();
    const created = await command("state", first);
    assert.equal(created.state.profile.onboarded, 0);
    assert.equal(created.state.wallet.cash, 10_000_000, "New game balance");
    const saved = await command("profile", first, {
      name: "QA Explorer",
      adult: true,
      share: false,
      level: "Beginner",
      goal: "Build a savings habit",
      minutes: "10",
      reminder: "18:00",
      remind: false,
      emailRemind: false,
      zone: "Asia/Kolkata",
      quietFrom: "21:00",
      quietUntil: "08:00",
      topics: "",
      assessment: "skip",
      avatar: "Compass",
    });
    assert.equal(saved.state.profile.name, "QA Explorer");
    if (process.env.MQ_VERIFY_SCHEDULER === "1") {
      assert.ok(process.env.CRON_SECRET, "Scheduler secret missing");
      const url = endpoint + "/api/reminders";
      const guest = await fetch(url);
      assert.equal(
        guest.status,
        401,
        "Scheduler rejects unauthenticated calls",
      );
      const headers = { Authorization: "Bearer " + process.env.CRON_SECRET };
      const tick = await fetch(url, {
        headers,
        signal: AbortSignal.timeout(55000),
      });
      assert.equal(tick.status, 200, "Authenticated hosted scheduler status");
      const result = await tick.json();
      assert.ok(
        result.prepared > 0,
        "Scheduler prepared the new learner’s adventure",
      );
      assert.equal(result.delivered, 0, "Scheduler QA sends no email");
      const retry = await fetch(url, {
        headers,
        signal: AbortSignal.timeout(55000),
      });
      assert.equal(retry.status, 200);
      assert.equal(
        (await retry.json()).prepared,
        0,
        "Scheduler retry is idempotent",
      );
      console.log(
        "Hosted scheduler rejected anonymous access, prepared daily plans, and produced no duplicates on retry",
      );
    }
    const daily = await command("daily", first, undefined, true);
    assert.equal(daily.state, null);
    assert.equal(daily.result.source, "Offline curriculum studio");
    const grade = await command("gradeDaily", first, {
      day: daily.result.day,
      picks: daily.result.questions.map(() => 0),
    });
    const second = await independentSession();
    const resumed = await command("daily", second, undefined, true);
    assert.deepEqual(
      resumed.result.result,
      grade.result,
      "Second session sees saved daily results",
    );
    const started = performance.now();
    const workspace = await command("state", second);
    assert.equal(workspace.state.profile.name, "QA Explorer");
    assert.equal(workspace.state.xp, grade.state.xp);
    console.log(
      "Hosted build verified signed-out protection, independent sign-ins, onboarding and shared quiz progress",
    );
    console.log(
      "Authenticated workspace request from build runner: " +
        Math.round(performance.now() - started) +
        " ms",
    );
  } finally {
    server.kill("SIGTERM");
    if (userId) {
      const { error } = await admin.auth.admin.deleteUser(userId);
      assert.ok(!error, "Temporary QA identity cleanup failed");
      console.log("Temporary hosted QA user and related profile removed");
    }
  }
}
