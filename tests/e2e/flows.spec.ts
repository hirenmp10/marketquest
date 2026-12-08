import { test, expect } from "@playwright/test";
test("guest onboarding, learning, trading, lab, league and deletion", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Adventure dashboard." }),
  ).toBeVisible();
  await page.getByRole("navigation", { name: "Workspace navigation" }).getByRole("link", { name: "More", exact: true }).click();
  await page.getByRole("link", { name: /Profile & settings/ }).click();
  await page.getByLabel("Display name").fill("Asha");
  await page.getByLabel("I am 18 or older").check();
  await page.getByLabel("Share my nickname").check();
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByText("Learning profile saved")).toBeVisible();
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Welcome back, Asha." }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Start learning" }).click();
  const d = page.getByRole("dialog");
  await expect(d).toBeVisible();
  await d.getByText("Worked Indian example", { exact: true }).click();
  await expect(d.locator("details[open] p")).toBeVisible();
  // Work through the provided choices with feedback, as a learner can.
  for (let i = 0; i < 3; i++) {
    await d.locator(".answers button").nth(i).click();
    await d.getByRole("button", { name: "Check answer" }).click();
    await expect(d.getByRole("status")).toBeVisible();
    if (await d.getByText("Lesson complete", { exact: false }).count()) break;
  }
  await expect(d.getByText("Lesson complete · +40 XP")).toBeVisible();
  await d.getByRole("button", { name: "Back to academy" }).click();
  await page.goto("/market");
  await page.getByRole("button", { name: "Review buy order" }).click();
  await page.getByRole("button", { name: "Confirm order" }).click();
  await expect(page.getByText(/Virtual order recorded/)).toBeVisible();
  await page.getByRole("button", { name: "Sell", exact: true }).click();
  await page.getByRole("button", { name: "Review sell order" }).click();
  await page.getByRole("button", { name: "Confirm order" }).click();
  await expect(page.getByText(/Virtual order recorded/)).toBeVisible();
  await page.getByRole("button", { name: "Buy", exact: true }).click();
  await page.getByLabel("Shares", { exact: true }).fill("100000");
  await page.getByRole("button", { name: "Review buy order" }).click();
  await page.getByRole("button", { name: "Confirm order" }).click();
  await expect(
    page.getByText("Insufficient available virtual cash").first(),
  ).toBeAttached();
  await page.getByRole("button", { name: "Close dialog" }).click();
  await page.goto("/portfolio");
  await expect(page.getByRole("cell", { name: "filled" })).toHaveCount(2);
  await expect(page.getByText(/Your wallet is all virtual cash/)).toBeVisible();
  await page.goto("/lab");
  await page.getByRole("button", { name: "Compound interest" }).click();
  await expect(page.locator(".calc-answer")).toContainText("11,910.16");
  await page.getByRole("button", { name: "Save scenario" }).click();
  await expect(page.getByText("Scenario saved")).toBeVisible();
  await page.goto("/friends");
  await page.getByLabel("League name").fill("Student explorers");
  await page
    .getByRole("button", { name: "Create league", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Student explorers" }),
  ).toBeVisible();
  await expect(page.locator(".quickrow")).toContainText("0 learning points");
  await page.goto("/profile");
  await page
    .getByRole("button", { name: "Delete account", exact: true })
    .click();
  await page.getByLabel("Deletion confirmation").fill("DELETE");
  await page.getByRole("button", { name: "Permanently delete" }).click();
  await expect(page.getByLabel("Display name")).toHaveValue("Explorer");
});
for (const width of [390, 768, 1440])
  test("navigation and layout at " + width, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await expect(
      page.getByRole("button", { name: "Start learning" }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({ path: info.outputPath("home-" + width + ".png") });
    if (width === 390) {
      await page
        .getByRole("navigation", { name: "Mobile navigation" })
        .getByRole("link", { name: "Market" })
        .click();
      await expect(
        page.getByRole("heading", { name: "Market simulator", exact: true }),
      ).toBeVisible();
      const prices = page.locator(".chart-axis span");
      await expect(prices).toHaveCount(4);
      await expect(prices.first()).toHaveCSS("font-size", "12px");
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    }
  });
test("scheduled reminders are authenticated and idempotent", async ({
  request,
}) => {
  const api = (op: string, data?: unknown) =>
    request.post("/api/game", { data: { op, data } });
  expect((await api("state")).ok()).toBe(true);
  await api("profile", {
    name: "Test learner",
    adult: false,
    share: false,
    minutes: "20",
    remind: true,
    reminder: "00:00",
    topics: "",
    goal: "Save",
    avatar: "Leaf",
    assessment: "skip",
    level: "Beginner",
  });
  expect((await request.get("/api/reminders")).status()).toBe(401);
  const opts = { headers: { authorization: "Bearer local-test-scheduler" } };
  expect((await request.get("/api/reminders", opts)).ok()).toBe(true);
  expect(
    (await (await request.get("/api/reminders", opts)).json()).created,
  ).toBe(0);
  expect(
    (
      await request.post("/api/game", {
        headers: { origin: "https://unrelated.example" },
        data: { op: "state" },
      })
    ).status(),
  ).toBe(403);
});

test("reserves and cancels a limit order, saves a hypothetical expense and reads a mentor explanation", async ({
  page,
}) => {
  await page.goto("/market");
  await page.getByLabel("Order type").selectOption("limit");
  await page.getByLabel("Limit price").fill("1");
  await page.getByRole("button", { name: "Review buy order" }).click();
  await page.getByRole("button", { name: "Confirm order" }).click();
  await expect(page.getByText(/Virtual order recorded/)).toBeVisible();
  await page.getByRole("link", { name: "Portfolio & orders" }).click();
  const pending = page.getByRole("row").filter({ hasText: "pending" });
  await expect(pending).toBeVisible();
  await pending.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("cell", { name: "cancelled" })).toBeVisible();
  await page.goto("/lab");
  await page.getByLabel("Fictional expense").fill("123.45");
  await page.getByRole("button", { name: "Record expense" }).click();
  await expect(page.getByText(/This month’s total is ₹123.45/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/This month’s total is ₹123.45/)).toBeVisible();
  await page.goto("/mentor");
  await page.getByLabel("Your question").fill("What is compound interest?");
  await page.getByRole("button", { name: "Ask Coach" }).click();
  await expect(page.locator(".callout")).toContainText("interest");
});
test("secondary workflows fit a phone and expose text headings", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  for (const [route, title] of [
    ["learn", "Learning atlas"],
    ["portfolio", "Virtual portfolio"],
    ["lab", "Finance lab"],
    ["quests", "Your quests"],
    ["friends", "Friends league"],
    ["mentor", "Finance Coach"],
    ["profile", "Set up your adventure"],
    ["legal", "Terms & privacy"],
  ]) {
    await page.goto("/" + route);
    await expect(
      page.getByRole("heading", { name: title, exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
});

test("standalone daily and mentor results avoid resending workspace state", async ({
  request,
}) => {
  const start = await request.post("/api/game", { data: { op: "state" } });
  expect(start.ok()).toBe(true);
  for (const [op, data] of [
    ["daily", undefined],
    [
      "mentor",
      {
        question: "What is compound interest?",
        style: "Beginner",
        context: false,
      },
    ],
  ] as const) {
    const response = await request.post("/api/game", {
      data: { op, data, resultOnly: true },
    });
    expect(response.ok()).toBe(true);
    const body = await response.json();
    expect(body.result.source).toMatch(/Offline/);
    expect(body.state).toBeNull();
  }
  const legacy = await request.post("/api/game", { data: { op: "daily" } });
  expect((await legacy.json()).state.wallet.cash).toBe(10_000_000);
});

test("mentor keeps follow-ups and offers a fresh conversation", async ({
  page,
}) => {
  await page.goto("/mentor");
  await page.getByLabel("Your question").fill("How can I budget my allowance?");
  await page.getByRole("button", { name: "Ask Coach" }).click();
  const conversation = page.getByRole("region", { name: "Conversation" });
  await expect(conversation).toContainText("How can I budget my allowance?");
  await page
    .getByLabel("Ask a follow-up")
    .fill("Can you explain that in steps?");
  await page.getByRole("button", { name: "Ask Coach" }).click();
  await expect(conversation.getByRole("article")).toHaveCount(2);
  await expect(conversation).toContainText("Your first budget");
  await page.getByRole("button", { name: "Start a new conversation" }).click();
  await expect(conversation).toHaveCount(0);
});

test("install action only appears when the browser offers installation", async ({
  page,
}) => {
  await page.goto("/profile");
  const button = page.getByRole("button", { name: "Install MarketQuest" });
  await expect(button).toHaveCount(0);
  await page.evaluate(() => {
    const event = new Event("beforeinstallprompt", { cancelable: true });
    Object.defineProperty(event, "prompt", {
      value: async () => ({ outcome: "accepted" }),
    });
    window.dispatchEvent(event);
  });
  await button.click();
  await expect(
    page.getByText("Open MarketQuest from the new app icon."),
  ).toBeVisible();
  await expect(page.getByText("Running as an installed app")).toHaveCount(0);
});

test("coach keeps an Academy topic while raising difficulty and explaining mistakes", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/learn");
  await page.getByRole("button", { name: /Savings Village/ }).click();
  await page.getByRole("button", { name: /Compound interest/ }).click();
  await page.getByRole("button", { name: "Ask Coach about this topic" }).click();
  await page.getByRole("button", { name: "Continue from Compound interest" }).click();
  await expect(page.getByRole("region", { name: "Conversation" })).toContainText("Compound interest · Foundation");
  await page.getByRole("button", { name: "Give me a harder question" }).click();
  const quiz = page.locator(".coach-practice fieldset");
  const scenario = await quiz.locator("legend").innerText();
  expect(scenario).toMatch(/first year\?$/);
  const principal = Number(scenario.match(/₹(\d+)/)?.[1]);
  const correct = principal / 10;
  const wrong = quiz.locator("label").filter({ hasText: String(principal + correct) });
  const chosen = (await wrong.innerText()).trim();
  await wrong.getByRole("radio").check();
  await page.getByRole("button", { name: "Check practice answer" }).click();
  await expect(page.locator(".coach-practice")).toContainText("You chose " + chosen);
  await expect(page.locator(".coach-practice")).toContainText(String(correct));
  await page.getByRole("button", { name: "Why is my answer wrong?" }).click();
  await expect(page.locator(".coach-practice")).toContainText("You found the balance");
  await page.getByRole("button", { name: "Practise independently" }).click();
  const followUp = page.locator(".coach-practice legend");
  await expect(followUp).toBeVisible();
  await expect(followUp).not.toHaveText(scenario);
  for (const [level, prompt] of [
    ["Mastery", /year two alone\?$/],
    ["Expert", /excluding the money added|after its fee/],
  ] as const) {
    await quiz.getByRole("radio").first().check();
    await page.getByRole("button", { name: "Check practice answer" }).click();
    await page.getByRole("button", { name: "Give me a harder question" }).click();
    await expect(page.getByRole("region", { name: "Conversation" })).toContainText("Compound interest · " + level);
    await expect(followUp).toHaveText(prompt);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test("coach keeps annual interest inputs and speaks through a worked table", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/mentor");
  await page.getByLabel("Your question").fill("Calculate compound interest on ₹10,000 at 10% for 2 years");
  await page.getByRole("button", { name: "Ask Coach", exact: true }).click();
  await expect(page.getByRole("table").last()).toContainText("₹12,100.00");
  await page.getByLabel("Ask a follow-up").fill("What about five years?");
  await page.getByRole("button", { name: "Ask Coach", exact: true }).click();
  await expect(page.getByRole("region", { name: "Conversation" })).toContainText("₹16,105.10");
  await page.getByRole("button", { name: "Explain more simply", exact: true }).click();
  await expect(page.getByRole("region", { name: "Conversation" })).toContainText("Picture each row");
  await expect(page.getByRole("table").last().getByRole("row")).toHaveCount(5);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});
