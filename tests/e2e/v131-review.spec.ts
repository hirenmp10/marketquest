import { expect, test } from "@playwright/test";

test("Coach keeps a grounded thread through unsupported turns and links real activities", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  await page.goto("/mentor");
  const reply = page.locator(".mentor-history article").last();
  async function ask(question: string, answer: RegExp) {
    await page.locator(".coach-composer textarea").fill(question);
    await page.getByRole("button", { name: "Ask Coach" }).click();
    await expect(reply).toContainText(answer);
  }
  await ask("Explain with other example.", /Which topic/);
  await ask("I want to understand stocks.", /fraction of a company/);
  const previous = await reply.locator(".pre").innerText();
  await ask("How do tidal turbines work?", /outside the reviewed curriculum/);
  await ask("Explain with other example.", /Example ·/);
  expect(await reply.locator(".pre").innerText()).not.toBe(previous);
  await ask("Calculate compound interest on ₹10,000 at 10% for 2 years", /12,100.00/);
  await ask("How do tidal turbines work?", /outside the reviewed curriculum/);
  await ask("What about five years?", /16,105.10/);
  await ask("How do I start business from small scale to large scale?", /working capital/);
  await reply.getByRole("button", { name: /Run a small shop/ }).click();
  await expect(page.getByLabel("Choose an adventure")).toHaveValue("shop");
  await page.goto("/mentor");
  await ask("Teach me investing.", /Saving sets money aside/);
  await reply.getByRole("button", { name: "Saving versus investing", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Saving versus investing" })).toBeVisible();
});

test("guided controls reach all six tutorials on an installed phone layout", async ({ page }, info) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    const match = window.matchMedia.bind(window);
    window.matchMedia = (query) => query === "(display-mode: standalone)"
      ? Object.defineProperty(match(query), "matches", { value: true }) : match(query);
  });
  const tours = [
    ["Find your way", "primary-home", "primary-learn", "primary-market", "primary-mentor", "primary-more"],
    ["Choose a lesson", "atlas", "lesson"],
    ["Try a financial", "adventure", "daily"],
    ["Read the virtual", "company", "wallet"],
    ["Connect phone", "notification-categories", "notification-actions"],
    ["Share MarketQuest", "share-app"],
  ];
  const panel = page.locator(".tour-card");
  for (const [name, ...anchors] of tours) {
    await page.goto("/help");
    await page.getByRole("button", { name: "Start · " + name }).click();
    for (const [i, anchor] of anchors.entries()) {
      const target = page.locator('[data-tour-anchor="' + anchor + '"]:visible').first();
      await expect(target).toBeVisible();
      await expect(panel).toContainText("Step " + (i + 1) + " of " + anchors.length);
      await expect(page.locator(".tour-spotlight")).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.screenshot({ path: info.outputPath(anchor + ".png"), animations: "disabled" });
      if (anchor === "atlas") await target.click();
      if (anchor === "lesson") {
        await target.click();
        await page.getByLabel("Lesson difficulty").selectOption("Expert");
        await expect(page.getByLabel("Lesson difficulty")).toHaveValue("Expert");
        await page.keyboard.press("Escape");
      }
      if (anchor === "adventure") await target.selectOption("shop");
      if (anchor === "share-app") {
        await target.getByRole("button").click();
        await page.getByRole("button", { name: "Show QR code" }).click();
        await expect(page.getByRole("img", { name: /QR code/ })).toBeVisible();
        await page.keyboard.press("Escape");
      }
      await panel.getByRole("button", { name: i + 1 === anchors.length ? "Finish" : "Next", exact: true }).click();
    }
    await expect(panel).toHaveCount(0);
  }
  await page.goto("/help");
  await page.getByRole("button", { name: /Start · Choose a lesson/ }).click();
  await panel.getByText("Next", { exact: true }).click();
  await panel.getByText("Pause", { exact: true }).click();
  await page.goto("/help");
  await page.getByRole("button", { name: /Resume · Choose a lesson/ }).click();
  await expect(panel).toContainText("Step 2 of 2");
  await panel.getByText("Skip tutorial").click();
});

test("the welcome tour follows the selected business goal and keeps completion", async ({ page }, info) => {
  test.setTimeout(90000);
  await page.goto("/help");
  await page.getByRole("button", { name: "Restart tutorial", exact: true }).click();
  const panel = page.locator(".tour-card");
  await expect(panel).toContainText("Welcome to MarketQuest");
  await page.screenshot({ path: info.outputPath("welcome.png") });
  await panel.getByText("Begin My Adventure").click();
  await panel.getByLabel("Financial knowledge").selectOption("Confident");
  await panel.getByLabel("Learning goal").selectOption("Learn business basics");
  await page.screenshot({ path: info.outputPath("personalization.png") });
  for (let step = 2; step <= 16; step++) {
    await expect(panel).toContainText("Step " + step + " of 16");
    if (step > 2) await expect(page.locator(".tour-spotlight")).toBeVisible();
    if (step === 13) await expect(panel).toContainText("Customer problems and research");
    await panel.getByRole("button", { name: step === 16 ? "Finish" : "Next", exact: true }).click();
  }
  await expect(page).toHaveURL(/\/learn$/);
  await page.reload();
  await expect(page.locator('[data-tour-anchor="lesson"]')).toContainText("Customer problems and research");
  await expect(panel).toHaveCount(0);
});
