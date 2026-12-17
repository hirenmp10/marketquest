// This test writes exclusively to the loopback GoTrue/PostgreSQL/Mailpit fixture.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { chromium, webkit, devices } from "@playwright/test";
import postgres from "postgres";

const app = "http://127.0.0.1:3193";
const auth = "https://localhost:3196/auth/v1";
const mail = "http://127.0.0.1:3197";
assert.equal(
  process.env.MQ_AUTH_AUDIT,
  "loopback",
  "Start the isolated fixture first",
);
const ca = readFileSync(process.env.NODE_EXTRA_CA_CERTS, "utf8");
const sql = postgres(
  "postgres://postgres:mq-fixture-local-pg@127.0.0.1:3194/marketquest_audit",
  {
    ssl: { ca, rejectUnauthorized: true },
  },
);
const engine = process.env.MQ_ENGINE === "webkit" ? webkit : chromium;
const browser = await engine.launch({
  executablePath:
    engine === chromium ? process.env.CHROMIUM_PATH || undefined : undefined,
});
const password = "Audit-fixture-verified-42";
const newPassword = "Audit-fixture-recovered-43";
const email = "learner-" + randomUUID() + "@example.test";
const secondEmail = "learner-" + randomUUID() + "@example.test";
const expiredEmail = "learner-" + randomUUID() + "@example.test";
const samples = {};
const passed = [];
const screenshotDir = process.env.MQ_TOUR_SCREENSHOTS;
if (screenshotDir) mkdirSync(screenshotDir, { recursive: true });
async function capture(page, name) {
  if (screenshotDir) await page.screenshot({ path: screenshotDir + "/" + name + ".png", animations: "disabled" });
}

async function request(op, token, data) {
  const response = await fetch(app + "/api/game", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify({ op, data }),
  });
  return { status: response.status, body: await response.json() };
}
async function authCall(path, data, token) {
  return fetch(auth + path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: "local-fixture-key",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify(data),
  });
}
async function messageFor(address, subject, exclude) {
  for (let attempt = 0; attempt < 40; attempt++) {
    const listing = await fetch(mail + "/api/v1/messages").then((r) =>
      r.json(),
    );
    const match = listing.messages?.find(
      (item) =>
        item.ID !== exclude &&
        item.Subject.toLowerCase().includes(subject) &&
        item.To.some((recipient) => recipient.Address === address),
    );
    if (match) {
      const item = await fetch(mail + "/api/v1/message/" + match.ID).then((r) =>
        r.json(),
      );
      const url = (item.Text || item.HTML)
        .replaceAll("&amp;", "&")
        .match(
          /https:\/\/localhost:3196(?:\/auth\/v1)?\/verify[^\s<>"']+/,
        )?.[0];
      assert.ok(
        url && new URL(url).origin === "https://localhost:3196",
        "Local verification link",
      );
      return { id: match.ID, url };
    }
    await delay(250);
  }
  throw Error("No fixture email for " + subject);
}
async function session(page) {
  return page.evaluate(() => {
    const key = Object.keys(localStorage).find((name) =>
      /^sb-.*-auth-token$/.test(name),
    );
    return key ? JSON.parse(localStorage.getItem(key)) : null;
  });
}
const dashboard = (page) =>
  page.getByRole("heading", { name: /Adventure dashboard|Welcome back/ });
async function login(page, address, secret, timed = false) {
  await page.goto(app, { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "Sign in", exact: true }).waitFor();
  assert.equal(await page.locator("form").getAttribute("method"), "post");
  if (timed) {
    // A password manager can populate the DOM without a React change event.
    await page.getByLabel("Email").evaluate((input, value) => {
      input.value = value;
    }, address);
  } else {
    await page.getByLabel("Email").fill(address);
  }
  await page.getByLabel("Password", { exact: true }).fill(secret);
  const before = performance.now();
  const response = page.waitForResponse((r) =>
    r.url().includes("grant_type=password"),
  );
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  const result = await response;
  assert.equal(result.status(), 200);
  if (timed) {
    await result.finished();
    const timing = result.request().timing().responseEnd;
    if (timing >= 0) samples.passwordRequestMs = Math.round(timing);
    else
      samples.passwordResponseObservedMs = Math.round(
        performance.now() - before,
      );
  }
  await dashboard(page).or(page.locator(".tour-card")).first().waitFor();
  if (timed)
    samples.signInToDashboardMs = Math.round(performance.now() - before);
}
async function profile(token, name) {
  const response = await request("profile", token, {
    name,
    level: "Beginner",
    goal: "Build a savings habit",
    minutes: "20",
    reminder: "18:00",
    remind: false,
    zone: "Asia/Kolkata",
    quietFrom: "21:00",
    quietUntil: "08:00",
    emailRemind: false,
    topics: "",
    adult: true,
    share: true,
    assessment: "skip",
    avatar: "Compass",
  });
  assert.equal(response.status, 200, "Onboarding");
  return response.body.state;
}
async function openDevice(options = {}) {
  const context = await browser.newContext({
    ...options,
    ignoreHTTPSErrors: true,
    serviceWorkers: "block",
  });
  return context.newPage();
}

try {
  assert.equal((await request("state")).status, 401);
  const a = await openDevice();
  await a.addInitScript(() => {
    window.auditPaint = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries())
        window.auditPaint = entry.startTime;
    }).observe({ type: "largest-contentful-paint", buffered: true });
  });
  await a.goto(app, { waitUntil: "networkidle" });
  const paint = Math.round(await a.evaluate(() => window.auditPaint));
  if (paint > 0) samples.signInLcpMs = paint;
  await a.getByRole("button", { name: "Create account", exact: true }).click();
  await a.getByLabel("Email").fill(email);
  await a.getByLabel("Password", { exact: true }).fill(password);
  const consent = a.getByRole("checkbox");
  assert.equal(
    await consent.evaluate((box) => box.validity.valueMissing),
    true,
  );
  await consent.check();
  await a.getByRole("button", { name: "Create account", exact: true }).click();
  await a.getByRole("heading", { name: "Check your email" }).waitFor();
  assert.ok(await a.getByRole("button", { name: /Resend in/ }).isDisabled());
  const original = await messageFor(email, "confirm");
  await a.getByRole("button", { name: "Back to sign in" }).click();
  await a.getByLabel("Password", { exact: true }).fill(password);
  await a.getByRole("button", { name: "Sign in", exact: true }).click();
  await a
    .getByRole("status")
    .getByText(/Confirm your email/)
    .waitFor();
  await a.clock.install();
  await a.clock.fastForward(62_000);
  await delay(2200);
  await a.getByRole("button", { name: "Resend confirmation" }).click();
  const replacement = await messageFor(email, "confirm", original.id);
  await a.clock.setSystemTime(new Date());
  await a.goto(replacement.url);
  await a.locator(".tour-intro").waitFor();
  assert.equal(await dashboard(a).count(), 0, "Welcome must precede the dashboard");
  await capture(a, "01-desktop-welcome");
  passed.push(
    "signup consent control, SMTP capture, unverified sign-in and confirmation resend",
  );

  const signed = await session(a);
  const first = await request("state", signed.access_token);
  assert.equal(first.body.state.wallet.cash, 10_000_000);
  const tour = a.locator(".tour-card");
  await tour.getByRole("heading", { name: "Welcome to MarketQuest" }).waitFor();
  await tour.getByRole("button", { name: "Begin My Adventure" }).click();
  await tour.getByLabel("Financial knowledge").selectOption("Some experience");
  await tour.getByLabel("Daily learning time").selectOption("10");
  await tour.getByLabel("Investing").check();
  await capture(a, "02-desktop-personalization");
  await tour.getByRole("button", { name: "Next", exact: true }).click();
  await tour.getByText("Step 3 of 16", { exact: true }).waitFor();
  await tour.getByRole("button", { name: "Exit for now" }).click();
  await tour.waitFor({ state: "hidden" });

  const guideDevice = await openDevice(devices["iPhone 13"]);
  await login(guideDevice, email, password);
  await guideDevice.goto(app + "/help");
  // The public guide can render while the authenticated workspace is being restored.
  await guideDevice.getByRole("button", { name: "Resume tutorial" }).waitFor();
  await guideDevice.locator(".public-guide").waitFor({ state: "detached" });
  await guideDevice.getByRole("heading", { name: "Help & User Guide" }).waitFor();
  assert.equal(await guideDevice.locator(".tour-card").count(), 0);
  await guideDevice.getByRole("searchbox", { name: "Search the guide" }).fill("iPhone");
  await guideDevice.getByText("Install on Android or iPhone").waitFor();
  assert.equal(await guideDevice.getByText("Market simulator and Portfolio", { exact: true }).count(), 0);
  await guideDevice.getByRole("button", { name: "Resume tutorial" }).click();
  const resumed = guideDevice.locator(".tour-card");
  await resumed.getByText("Step 3 of 16", { exact: true }).waitFor();
  await guideDevice.locator(".tour-spotlight").waitFor();
  await capture(guideDevice, "03-phone-resumed-dashboard");
  await resumed.getByRole("button", { name: "Next", exact: true }).click();
  await guideDevice.waitForURL("**/learn");
  await guideDevice.locator('.bottomnav [data-tour-nav="learn"][aria-current="page"]').waitFor();
  await guideDevice.locator(".tour-spotlight").waitFor();
  await capture(guideDevice, "03b-phone-academy");
  await resumed.getByRole("button", { name: "Back", exact: true }).click();
  await resumed.getByText("Step 3 of 16", { exact: true }).waitFor();
  await resumed.getByRole("button", { name: "Back", exact: true }).click();
  assert.equal(await resumed.getByLabel("Daily learning time").inputValue(), "10");
  assert.equal(await resumed.getByLabel("Investing").isChecked(), true);
  await resumed.getByRole("button", { name: "Explore on my own" }).click();
  await resumed.waitFor({ state: "hidden" });
  await a.reload();
  await dashboard(a).waitFor();
  assert.equal(await tour.count(), 0);
  await a.goto(app + "/help");
  await a.getByRole("button", { name: "Restart tutorial" }).click();
  await tour.getByRole("button", { name: "Begin My Adventure" }).click();
  await tour.getByLabel("Learning goal").selectOption("Learn business basics");
  await tour.getByRole("button", { name: "Next", exact: true }).click();
  const captures = [
    "04-desktop-dashboard", "05-academy", "06-market", "07-portfolio", "08-finance-lab",
    "09-quests", "10-friends", "11-mentor", "12-profile", "13-help",
    "14-first-lesson-spotlight", "15-virtual-wallet", "16-sample-trade", "17-daily-challenge",
  ];
  for (const [index, name] of captures.entries()) {
    await tour.getByText("Step " + (index + 3) + " of 16", { exact: true }).waitFor();
    await a.locator(".tour-spotlight").waitFor();
    if (index === 0 && screenshotDir) {
      const viewport = a.viewportSize();
      await a.setViewportSize({ width: 1280, height: 650 });
      const brand = await a.locator(".rail > .brand").boundingBox();
      const rail = await a.locator(".rail").boundingBox();
      assert.ok(brand && rail && brand.x >= rail.x && brand.x + brand.width <= rail.x + rail.width);
      await capture(a, "04b-compact-desktop-sidebar");
      await a.setViewportSize(viewport);
    }
    if (name === "14-first-lesson-spotlight")
      await tour.getByText("Customer problems and research", { exact: true }).waitFor();
    await capture(a, name);
    await tour.getByRole("button", { name: index === captures.length - 1 ? "Finish" : "Next", exact: true }).click();
  }
  await a.waitForURL("**/learn");
  const recommendedId = (await request("state", signed.access_token)).body.state.next;
  const [recommended] = await sql`select topic from public.objectives where id=${recommendedId}`;
  await a.locator('[data-tour-anchor="lesson"]').click();
  await a.getByRole("dialog", { name: recommended.topic }).waitFor();
  await capture(a, "18-first-recommended-lesson");
  await a.keyboard.press("Escape");
  await a.reload();
  await a.getByRole("heading", { name: "Learning atlas" }).waitFor();
  assert.equal(await tour.count(), 0, "Completed tour should not reappear");
  const afterTour = (await request("state", signed.access_token)).body.state;
  assert.equal(afterTour.wallet.cash, 10_000_000);
  assert.equal(afterTour.xp, 0);
  passed.push("full first-time tour, cross-device resumption, skip, completion, Help search and first lesson preserve wallet and XP");

  await profile(signed.access_token, "Audit Learner");
  await profile(signed.access_token, "Audit Learner");
  const initial = (await request("state", signed.access_token)).body.state;
  assert.equal(initial.xp, 0);
  const symbol = initial.market[0].symbol;
  const order = await request("order", signed.access_token, {
    symbol,
    side: "buy",
    kind: "market",
    qty: 1,
    cap: 0,
    tick: initial.tick,
    requestId: randomUUID(),
  });
  assert.equal(order.status, 200, "Order fixture");
  const pending = await request("order", signed.access_token, {
    symbol,
    side: "buy",
    kind: "limit",
    qty: 1,
    cap: 1,
    tick: initial.tick,
    requestId: randomUUID(),
  });
  assert.equal(pending.status, 200);
  const pendingOrder = pending.body.state.orders.find(
    (row) => row.status === "pending",
  );
  assert.ok(pendingOrder);
  const assigned = await request("lesson", signed.access_token, initial.next);
  assert.equal(assigned.status, 200);
  assert.equal(assigned.body.result.correct, undefined);
  const lessonId = assigned.body.result.id;
  const [lesson] =
    await sql`select body from public.lessons where id=${lessonId}`;
  const choice = JSON.parse(lesson.body).correct;
  assert.ok(
    (await request("answer", signed.access_token, { id: lessonId, choice }))
      .body.result.earned > 0,
  );
  assert.equal(
    (await request("answer", signed.access_token, { id: lessonId, choice }))
      .body.result.earned,
    0,
  );
  assert.equal(
    (
      await request("expense", signed.access_token, {
        category: "Food",
        amount: 12345,
        day: initial.today,
        requestId: randomUUID(),
      })
    ).status,
    200,
  );
  assert.equal(
    (await request("journal", signed.access_token, "Private audit scenario"))
      .status,
    200,
  );
  assert.equal((await request("group", signed.access_token, {
    action: "create", value: "Unverified account league",
  })).status, 403);
  await sql`update auth.users set raw_app_meta_data=raw_app_meta_data ||
    ${sql.json({ marketquest_adult_verified_at: new Date().toISOString() })}
    where id=${signed.user.id}`;
  assert.equal(
    (
      await request("group", signed.access_token, {
        action: "create",
        value: "Private audit league",
      })
    ).status,
    200,
  );
  const daily = await request("daily", signed.access_token);
  assert.equal(
    (
      await request("gradeDaily", signed.access_token, {
        day: daily.body.result.day,
        picks: daily.body.result.questions.map(() => 0),
      })
    ).status,
    200,
  );
  assert.equal(
    (await request("admin", signed.access_token, { action: "list" })).status,
    403,
  );
  const persisted = (await request("state", signed.access_token)).body.state;

  const duplicate = await authCall("/signup", { email, password });
  assert.ok(
    duplicate.status === 200 ||
      duplicate.status === 422 ||
      duplicate.status === 429,
  );
  assert.equal(
    (
      await sql`select count(*)::int as n from auth.users where email=${email}`
    )[0].n,
    1,
  );
  const bad = await authCall("/token?grant_type=password", {
    email,
    password: "incorrect-password",
  });
  assert.equal(bad.status, 400);
  const oldLink = await openDevice();
  await oldLink.goto(replacement.url);
  await oldLink
    .getByText(/confirmation link has expired or was already used/i)
    .waitFor();
  assert.equal(
    (await authCall("/signup", { email: expiredEmail, password })).status,
    200,
  );
  const expired = await messageFor(expiredEmail, "confirm");
  const [unconfirmed] =
    await sql`update auth.users set confirmation_sent_at=now()-interval '2 hours' where email=${expiredEmail} returning id`;
  await sql`update auth.one_time_tokens set created_at=now()-interval '2 hours' where user_id=${unconfirmed.id}`;
  await oldLink.goto(expired.url);
  await oldLink
    .getByText(/confirmation link has expired or was already used/i)
    .waitFor();
  assert.equal(
    (
      await sql`select email_confirmed_at from auth.users where id=${unconfirmed.id}`
    )[0].email_confirmed_at,
    null,
  );
  passed.push(
    "wrong password, duplicate user prevention, reused and expired confirmation links",
  );

  const pixel = await openDevice(devices["Pixel 7"]);
  const iphone = await openDevice(devices["iPhone 13"]);
  await Promise.all([
    login(pixel, email, password, true),
    login(iphone, email, password),
  ]);
  for (const page of [pixel, iphone]) {
    const active = await session(page);
    const response = await request("state", active.access_token);
    assert.equal(response.body.state.profile.name, "Audit Learner");
    assert.deepEqual(response.body.state.wallet, persisted.wallet);
    assert.equal(response.body.state.xp, persisted.xp);
    assert.deepEqual(response.body.state.orders, persisted.orders);
    assert.deepEqual(response.body.state.completed, persisted.completed);
    assert.deepEqual(response.body.state.badges, persisted.badges);
    assert.deepEqual(
      response.body.state.profile.preferences,
      persisted.profile.preferences,
    );
    assert.deepEqual(response.body.state.expenses, persisted.expenses);
    assert.deepEqual(response.body.state.journals, persisted.journals);
    assert.deepEqual(response.body.state.groups, persisted.groups);
    assert.deepEqual(
      (await request("daily", active.access_token)).body.result.result,
      (await request("daily", signed.access_token)).body.result.result,
    );
  }
  assert.equal(
    (
      await sql`select count(*)::int as n from public.wallets where owner=${signed.user.id}`
    )[0].n,
    1,
  );
  passed.push(
    "concurrent device sessions, synchronized account data and one wallet",
  );

  const second = await authCall("/signup", { email: secondEmail, password });
  assert.equal(second.status, 200);
  const secondLink = await messageFor(secondEmail, "confirm");
  assert.equal(
    (await fetch(secondLink.url, { redirect: "manual" })).status,
    303,
  );
  const other = await openDevice();
  const otherSimultaneous = await openDevice();
  await Promise.all([
    login(other, secondEmail, password),
    login(otherSimultaneous, secondEmail, password),
  ]);
  await other.getByRole("button", { name: "Skip Introduction" }).click();
  await other.locator(".tour-card").waitFor({ state: "hidden" });
  await otherSimultaneous.reload();
  await dashboard(otherSimultaneous).waitFor();
  const otherSession = await session(other);
  const stranger = await request("state", otherSession.access_token);
  assert.equal(stranger.body.state.wallet.cash, 10_000_000);
  assert.equal(
    (
      await sql`select count(*)::int as n from public.wallets where owner=${otherSession.user.id}`
    )[0].n,
    1,
  );
  for (const field of ["orders", "completed", "expenses", "journals", "groups"])
    assert.deepEqual(stranger.body.state[field], []);
  assert.equal(stranger.body.state.xp, 0);
  assert.ok(
    (await request("cancel", otherSession.access_token, pendingOrder.id))
      .status >= 400,
  );
  assert.equal(
    (
      await request("answer", otherSession.access_token, {
        id: lessonId,
        choice,
      })
    ).status,
    404,
  );
  assert.equal(
    (
      await request(
        "removeExpense",
        otherSession.access_token,
        persisted.expenses[0].id,
      )
    ).status,
    200,
  );
  const stillPrivate = (await request("state", signed.access_token)).body.state;
  assert.deepEqual(stillPrivate.expenses, persisted.expenses);
  assert.equal(
    stillPrivate.orders.find((row) => row.id === pendingOrder.id).status,
    "pending",
  );
  assert.equal(
    (await request("cancel", signed.access_token, pendingOrder.id)).status,
    200,
  );
  passed.push(
    "concurrent first use creates one wallet, and another account cannot access private records",
  );

  const reopened = await browser.newContext({
    ignoreHTTPSErrors: true,
    storageState: await iphone.context().storageState(),
  });
  const savedSessionPage = await reopened.newPage();
  let newPasswordRequests = 0;
  savedSessionPage.on("request", (call) => {
    if (call.url().includes("grant_type=password")) newPasswordRequests++;
  });
  const restoreBegan = performance.now();
  await savedSessionPage.goto(app);
  await dashboard(savedSessionPage).waitFor();
  samples.rememberedSessionMs = Math.round(performance.now() - restoreBegan);
  assert.equal(newPasswordRequests, 0);
  assert.equal((await session(savedSessionPage)).user.id, signed.user.id);
  await reopened.close();
  passed.push("remembered session restores without sending credentials again");

  await pixel.evaluate(() => {
    const key = Object.keys(localStorage).find((name) =>
      /^sb-.*-auth-token$/.test(name),
    );
    const value = JSON.parse(localStorage.getItem(key));
    value.expires_at = Math.floor(Date.now() / 1000) - 1;
    localStorage.setItem(key, JSON.stringify(value));
  });
  const refreshBegan = performance.now();
  const refreshing = pixel.waitForResponse((r) =>
    r.url().includes("grant_type=refresh_token"),
  );
  await pixel.reload();
  const refreshed = await refreshing;
  assert.equal(refreshed.status(), 200);
  const refreshObserved = Math.round(performance.now() - refreshBegan);
  await refreshed.finished();
  const refreshDuration = refreshed.request().timing().responseEnd;
  if (refreshDuration >= 0)
    samples.refreshRequestMs = Math.round(refreshDuration);
  samples.reloadToRefreshResponseMs = refreshObserved;
  await dashboard(pixel).waitFor();
  samples.reloadToDashboardMs = Math.round(performance.now() - refreshBegan);
  assert.equal((await session(pixel)).user.id, signed.user.id);
  await pixel.route("**/api/game", (route) =>
    route.continue({
      headers: {
        ...route.request().headers(),
        authorization: "Bearer expired.invalid.token",
      },
    }),
  );
  await pixel.getByRole("link", { name: "Market", exact: true }).last().click();
  await pixel.getByRole("button", { name: "Refresh quotes" }).click();
  await pixel.getByRole("heading", { name: "Sign in", exact: true }).waitFor();
  passed.push("automatic refresh and active API rejection clears workspace");

  await iphone.goto(app + "/profile");
  const signOut = iphone.getByRole("button", { name: "Sign out", exact: true });
  await signOut.waitFor();
  const signOutStarted = performance.now();
  const logout = iphone.waitForResponse((r) => r.url().includes("/logout"));
  await signOut.click();
  const logoutResponse = await logout;
  assert.ok(logoutResponse.ok());
  await logoutResponse.finished();
  const logoutDuration = logoutResponse.request().timing().responseEnd;
  if (logoutDuration >= 0) samples.logoutRequestMs = Math.round(logoutDuration);
  else
    samples.logoutResponseObservedMs = Math.round(
      performance.now() - signOutStarted,
    );
  await iphone.getByRole("heading", { name: "Sign in", exact: true }).waitFor();
  const originalSession = await session(a);
  assert.equal(
    (await request("state", originalSession.access_token)).status,
    200,
  );
  passed.push(
    "logout revokes this device while another session remains signed in",
  );

  await iphone.getByRole("button", { name: "Forgot password?" }).click();
  await iphone.getByLabel("Email").fill(email);
  await iphone.getByRole("button", { name: "Send reset link" }).click();
  await iphone.getByText(/If an account exists/).waitFor();
  const recovery = await messageFor(email, "reset");
  await iphone.goto(recovery.url);
  await iphone
    .getByRole("heading", { name: "Set your new password" })
    .waitFor();
  await iphone.getByLabel("New password", { exact: true }).fill(newPassword);
  await iphone
    .getByRole("button", { name: "Set new password", exact: true })
    .click();
  await iphone.getByRole("button", { name: "Sign out", exact: true }).waitFor();
  assert.equal(
    (await authCall("/token?grant_type=password", { email, password })).status,
    400,
  );
  const replay = await openDevice();
  await replay.goto(recovery.url);
  await replay
    .getByText(/reset link has expired or was already used/i)
    .waitFor();
  const invalid = await openDevice();
  await invalid.goto(
    app +
      "/profile#access_token=invalid&refresh_token=invalid&expires_in=3600&token_type=bearer&type=recovery",
  );
  await invalid
    .getByText("This reset link is invalid. Request a new one.")
    .waitFor();
  passed.push(
    "real recovery email, password reset, reused and invalid recovery link",
  );

  // Simulate the provider exchange while a different learner's real session
  // is still stored. The resulting workspace must load the exchanged identity.
  const returning = await openDevice();
  await login(returning, secondEmail, password);
  const payload = await authCall("/token?grant_type=password", {
    email,
    password: newPassword,
  });
  assert.equal(payload.status, 200);
  const linkedSession = await payload.json();
  async function storeVerifier() {
    await returning.evaluate(() => {
      const key = Object.keys(localStorage).find((name) =>
        /^sb-.*-auth-token$/.test(name),
      );
      if (!key) throw Error("Expected a stored browser session");
      localStorage.setItem(key + "-code-verifier", JSON.stringify("fixture-verifier"));
    });
  }
  await storeVerifier();
  const tokens = [];
  returning.on("request", (r) => {
    if (new URL(r.url()).pathname === "/api/game") tokens.push(r.headers().authorization);
  });
  let releaseExchange;
  const exchangeGate = new Promise((resolve) => { releaseExchange = resolve; });
  await returning.route("**/auth/v1/token?grant_type=pkce", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    const { auth_code: code } = route.request().postDataJSON();
    const approved = code === "fixture-code";
    if (approved) await exchangeGate;
    await route.fulfill({
      status: approved ? 200 : 400,
      headers: { "access-control-allow-origin": app },
      json: approved ? linkedSession : { code: "bad_code_verifier", msg: "Fixture rejection" },
    });
  });
  const exchangeRequest = returning.waitForRequest((r) =>
    r.url().includes("grant_type=pkce") && r.method() === "POST",
  );
  await returning.goto(app + "/?oauth=google&code=fixture-code", { waitUntil: "domcontentloaded" });
  await exchangeRequest;
  try {
    assert.equal(await dashboard(returning).count(), 0);
    assert.deepEqual(tokens, []);
  } finally {
    releaseExchange();
  }
  await returning.getByRole("heading", { name: /Welcome back, Audit Learner/ }).waitFor();
  assert.ok(tokens.length > 0);
  assert.ok(tokens.every((token) => token === "Bearer " + linkedSession.access_token));

  await storeVerifier();
  tokens.length = 0;
  await returning.goto(app + "/?oauth=google&code=rejected-code");
  await returning.getByRole("alert").getByText(/Google sign-in couldn’t be completed/).waitFor();
  assert.deepEqual(tokens, []);
  await returning.reload();
  await returning.getByRole("alert").getByText(/Google sign-in couldn’t be completed/).waitFor();
  assert.equal(await dashboard(returning).count(), 0);
  assert.deepEqual(tokens, []);
  passed.push("Google callback waits for the exchanged learner and blocks a stale workspace after failure and reload");

  const deletion = await openDevice();
  await login(deletion, email, newPassword);
  await deletion.goto(app + "/profile");
  await deletion
    .getByRole("button", { name: "Delete account", exact: true })
    .click();
  await deletion.getByLabel("Deletion confirmation").fill("DELETE");
  await deletion.getByRole("button", { name: "Permanently delete" }).click();
  await deletion
    .getByRole("heading", { name: "Sign in", exact: true })
    .waitFor();
  assert.equal(
    (
      await sql`select count(*)::int as n from auth.users where email=${email}`
    )[0].n,
    0,
  );
  assert.equal(
    (
      await sql`select count(*)::int as n from public.wallets where owner=${signed.user.id}`
    )[0].n,
    0,
  );
  assert.equal((await request("state", otherSession.access_token)).status, 200);
  passed.push(
    "hosted account deletion removes Auth identity and wallet and preserves the other account",
  );

  // Reserved synthetic identity in the isolated Auth and Mailpit fixture.
  const guardianEmail = "guardian-" + randomUUID() + "@example.test";
  const now = new Date().toISOString();
  const guardianConsent = {
    notice: "marketquest-india-v1",
    verifiedAt: now,
    consentedAt: now,
  };
  const enrollment = await authCall("/admin/users", {
    email: guardianEmail,
    password: randomUUID(),
    email_confirm: false,
    app_metadata: { marketquest_guardian_consent: guardianConsent },
  }, process.env.SUPABASE_SERVICE_ROLE_KEY);
  assert.ok(enrollment.ok, "The operator can provision a guardian-controlled account");
  const { id: guardianId } = await enrollment.json();
  const guardianPage = await openDevice();
  await guardianPage.goto(app + "/legal");
  await guardianPage.getByRole("heading", { name: "Younger learners" }).waitFor();
  await guardianPage.goto(app);
  await guardianPage.getByRole("button", { name: "Forgot password?" }).click();
  await guardianPage.getByLabel("Email", { exact: true }).fill(guardianEmail);
  await guardianPage.getByRole("button", { name: "Send reset link" }).click();
  const setup = await messageFor(guardianEmail, "reset");
  await guardianPage.goto(setup.url);
  await guardianPage.getByLabel("New password", { exact: true }).fill(newPassword);
  await guardianPage.getByRole("button", { name: "Set new password" }).click();
  await guardianPage.getByRole("heading", { name: "Welcome to MarketQuest" }).waitFor();
  const guardianSession = await session(guardianPage);
  assert.equal(guardianSession.user.id, guardianId);
  const guardianToken = guardianSession.access_token;
  const guardianState = (await request("state", guardianToken)).body.state;
  assert.equal(guardianState.privateLearning, "guardian");
  assert.equal(guardianState.wallet.available, 10000000);
  assert.deepEqual(guardianState.groups, []);
  assert.equal((await request("group", guardianToken, { action: "create", value: "Fixture" })).status, 403);
  const privateProfile = {
    name: "Explorer", adult: false, share: false, level: "Beginner",
    goal: "Save", minutes: "5", context: "School and family", reminder: "18:00", remind: false,
    topics: "", assessment: "skip", avatar: "Compass",
  };
  assert.equal((await request("profile", guardianToken, {
    ...privateProfile, adult: true, share: true,
  })).status, 403);
  assert.equal((await request("profile", guardianToken, privateProfile)).status, 200);
  const youngerAssessment = await request("assessment", guardianToken, 5);
  assert.equal(youngerAssessment.status, 200);
  assert.equal(youngerAssessment.body.result.questions.length, 10);
  assert.ok(youngerAssessment.body.result.questions.every((q) => !("correct" in q)));
  const [investmentExam] = await sql`select questions from public.assessments where id=${youngerAssessment.body.result.id}`;
  const mastered = await request("grade", guardianToken, {
    id: youngerAssessment.body.result.id,
    picks: JSON.parse(investmentExam.questions).map((q) => q.correct),
  });
  assert.equal(mastered.body.result.score, 10);
  assert.equal(mastered.body.state.mastery.find((item) => item.objective === "5-5").score, 3);
  assert.equal(mastered.body.state.wallet.available, guardianState.wallet.available);
  assert.deepEqual(mastered.body.state.completed, []);
  const higher = await request("lesson", guardianToken, { objective: "5-5", level: "Expert" });
  assert.equal(higher.body.result.difficulty, "Expert");
  assert.match(higher.body.result.scenario, /fictional (?:portfolio|project)/);
  const [certification] = await sql`select day from public.activities where owner=${guardianId} and kind='expert-eligible/5-5'`;
  assert.ok(certification.day > guardianState.today);
  await sql`update public.activities set day=${guardianState.today} where owner=${guardianId} and kind='expert-eligible/5-5'`;
  const [expertAnswer] = await sql`select body from public.lessons where id=${higher.body.result.id}`;
  const gotExpert = await request("answer", guardianToken, {
    id: higher.body.result.id, choice: JSON.parse(expertAnswer.body).correct,
  });
  assert.equal(gotExpert.body.state.mastery.find((item) => item.objective === "5-5").score, 4);
  assert.equal((await request("lesson", guardianToken, "5-5")).body.result.difficulty, "Expert");
  assert.equal((await request("lesson", guardianToken, "3-1")).body.result.difficulty, "Foundation");
  const privatePlan = (await request("daily", guardianToken)).body.result;
  assert.equal(privatePlan.source, "Offline curriculum studio");
  assert.equal(privatePlan.minutes, 5);
  assert.equal(privatePlan.optionalChallenge, "5-5");
  assert.ok(privatePlan.questions.some(({ level }) => level === "Expert"));
  assert.equal((await request("group", guardianToken, { action: "create", value: "Fixture" })).status, 403);

  const youngerPhone = await openDevice(devices["Pixel 7"]);
  await login(youngerPhone, guardianEmail, newPassword);
  const skip = youngerPhone.getByRole("button", { name: "Skip Introduction" });
  if (await skip.isVisible()) await skip.click();
  await youngerPhone.getByRole("button", { name: /Give me a harder challenge/ }).click();
  const expertDialog = youngerPhone.getByRole("dialog", { name: "Risk and return" });
  await expertDialog.getByLabel("Lesson difficulty").waitFor();
  assert.equal(await expertDialog.getByLabel("Lesson difficulty").inputValue(), "Expert");
  assert.equal(await youngerPhone.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await capture(youngerPhone, "adaptive-01-guardian-android-expert");
  await expertDialog.getByRole("button", { name: "Explain this more simply" }).focus();
  await youngerPhone.keyboard.press("Enter");
  await expertDialog.getByLabel("Lesson difficulty").locator("option:checked").filter({ hasText: "Foundation" }).waitFor({ state: "attached" });
  await expertDialog.getByRole("button", { name: "Show a hint" }).click();
  await expertDialog.getByRole("status").waitFor();
  await capture(youngerPhone, "adaptive-02-guardian-android-simpler");

  const adultEmail = "adult-beginner-" + randomUUID() + "@example.test";
  const adultEnrollment = await authCall("/admin/users", {
    email: adultEmail,
    password,
    email_confirm: true,
    app_metadata: { marketquest_adult_verified_at: now },
  }, process.env.SUPABASE_SERVICE_ROLE_KEY);
  assert.ok(adultEnrollment.ok);
  const adult = await openDevice();
  await login(adult, adultEmail, password);
  await adult.getByRole("button", { name: "Skip Introduction" }).click();
  const adultSession = await session(adult);
  const beginner = await request("state", adultSession.access_token);
  assert.equal(beginner.body.state.next, "1-1");
  assert.equal(beginner.body.state.challenge, null);
  const adultPlan = (await request("daily", adultSession.access_token)).body.result;
  assert.equal(adultPlan.objective, "1-1");
  assert.ok(adultPlan.questions.some(({ level }) => level === "Foundation"));
  assert.ok(adultPlan.questions.every(({ level }) => !level || level === "Foundation"));
  await adult.getByRole("button", { name: "Start learning", exact: true }).click();
  const foundationDialog = adult.getByRole("dialog", { name: "Needs and wants" });
  await foundationDialog.getByLabel("Lesson difficulty").waitFor();
  assert.equal(await foundationDialog.getByLabel("Lesson difficulty").inputValue(), "Foundation");
  await capture(adult, "adaptive-03-adult-desktop-foundation");
  await foundationDialog.getByRole("button", { name: "Close dialog" }).click();
  await adult.getByRole("button", { name: "Take the placement check" }).click();
  const placement = adult.getByRole("dialog", { name: "Choose your starting level" });
  const proceed = placement.getByRole("button", { name: "Check and continue" });
  const topic = placement.getByLabel("Choose a topic");
  const begin = placement.getByRole("button", { name: "Begin check" });
  await topic.waitFor();
  assert.equal(await begin.isDisabled(), true);
  await topic.selectOption("3-2");
  await begin.click();
  await placement.getByText(/Topic 1 of 1.*Practice/).waitFor();
  await capture(adult, "adaptive-04-placement-desktop");
  assert.equal(await proceed.isDisabled(), true);
  await placement.getByRole("radio").first().check();
  assert.equal(await proceed.isEnabled(), true);
  const prompt = await placement.locator("legend").textContent();
  await adult.reload();
  await adult.getByRole("button", { name: "Take the placement check" }).click();
  await placement.getByText(prompt, { exact: true }).waitFor();
  await placement.getByRole("button", { name: "I’m unsure" }).click();
  await placement.getByText("Suggested starting levels", { exact: true }).waitFor();
  await placement.getByText(/Foundation/).waitFor();
  await placement.getByText(/Limited evidence/).waitFor();
  const afterPlacement = (await request("state", adultSession.access_token)).body.state;
  assert.deepEqual(afterPlacement.mastery, beginner.body.state.mastery);
  assert.equal(afterPlacement.xp, beginner.body.state.xp);
  assert.equal(afterPlacement.wallet.available, beginner.body.state.wallet.available);
  passed.push("an authenticated learner resumes topical placement after reload without earning mastery or changing the wallet");
  passed.push("synthetic age-10 guardian account demonstrates investing mastery, accesses expert content on a second device, stays foundational in banking and remains private; verified adult beginner starts at foundations");
  await sql`update auth.users set raw_app_meta_data=raw_app_meta_data ||
    ${sql.json({ marketquest_guardian_consent: { ...guardianConsent, revokedAt: now } })}
    where id=${guardianId}`;
  assert.equal((await request("state", guardianToken)).body.code, "admission_required");
  await sql`delete from public.daily_sessions where owner=${guardianId}`;
  const scheduler = await fetch(app + "/api/reminders", {
    headers: { authorization: "Bearer " + process.env.CRON_SECRET },
  });
  assert.equal(scheduler.status, 200, "Local fixture scheduler still runs");
  const [revokedPlans] = await sql`select count(*)::int as n from public.daily_sessions where owner=${guardianId}`;
  assert.equal(revokedPlans.n, 0, "No scheduled practice after guardian consent withdrawal");
  passed.push("guardian setup through email, private learning, consent withdrawal and scheduler exclusion");
} finally {
  console.log(JSON.stringify({ passed, samples }, null, 2));
  await browser.close();
  await sql.end();
}
