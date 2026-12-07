import { test, expect, devices } from "@playwright/test";

test("compact navigation has one set of destinations, with active parents and browser history", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/profile");
  const rail = page.getByRole("navigation", { name: "Workspace navigation" });
  const bottom = page.getByRole("navigation", { name: "Mobile navigation" });
  await expect(rail).toBeHidden();
  await expect(bottom.getByRole("link")).toHaveText(["Home", "Learn", "Market", "Coach", "More"]);
  await expect(bottom.getByRole("link", { name: "More", exact: true })).toHaveAttribute("aria-current", "location");
  await expect(page.getByRole("button", { name: "Open navigation" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Open profile" })).toHaveCount(0);
  const market = bottom.getByRole("link", { name: "Market", exact: true });
  expect((await market.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await market.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Market simulator" })).toBeVisible();
  await page.getByRole("link", { name: "Portfolio & orders", exact: true }).click();
  await expect(market).toHaveAttribute("aria-current", "location");
  await page.goBack();
  await expect(page).toHaveURL(/\/market$/);
  await page.goForward();
  await expect(page).toHaveURL(/\/portfolio$/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test("desktop sections and the More index reach every public workspace feature", async ({ page }) => {
  await page.goto("/more");
  const rail = page.getByRole("navigation", { name: "Workspace navigation" });
  await expect(rail.getByRole("link")).toHaveText(["Home", "Learn", "Market", "Coach", "More"]);
  await expect(page.getByRole("navigation", { name: "Mobile navigation" })).toBeHidden();
  for (const [name, path] of [
    ["Finance lab", "lab"], ["Friends league", "friends"], ["Profile & settings", "profile"],
    ["Help & User Guide", "help"], ["Terms & privacy", "legal"],
  ]) {
    await page.locator("main").getByRole("link", { name: new RegExp(name) }).click();
    await expect(page).toHaveURL(new RegExp("/" + path + "$"));
    await rail.getByRole("link", { name: "More", exact: true }).click();
  }
  await rail.getByRole("link", { name: "Learn", exact: true }).click();
  await page.getByRole("link", { name: "Daily practice & quests", exact: true }).click();
  await expect(rail.getByRole("link", { name: "Learn", exact: true })).toHaveAttribute("aria-current", "location");
  await rail.getByRole("link", { name: "Coach", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Finance Coach", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Notifications", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Notifications", exact: true })).toBeVisible();
});

for (const name of ["iPhone 13", "Pixel 7"] as const) {
  test(
    name + " reads a saved daily session and the install manifest",
    async ({ browser, baseURL }, info) => {
      const context = await browser.newContext({ ...devices[name], baseURL });
      try {
        const page = await context.newPage();
        await page.goto("/profile");
        await expect(
          page.getByRole("option", { name: "Gem · 80 XP" }),
        ).toBeDisabled();
        await page.goto("/quests");
        await page.getByRole("button", { name: "Open daily session" }).click();
        await expect(page.getByText("Offline curriculum studio")).toBeVisible();
        const sets = page.locator("fieldset");
        for (const set of await sets.all())
          await set.getByRole("radio").first().check();
        await page.getByRole("button", { name: "Check daily answers" }).click();
        await expect(page.getByText(/correct · .* XP earned/)).toBeVisible();
        await page.reload();
        await page.getByRole("button", { name: "Open daily session" }).click();
        await expect(page.getByText(/correct · .* XP earned/)).toBeVisible();
        await page.screenshot({
          path: info.outputPath(name.replaceAll(" ", "-") + ".png"),
        });
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBe(true);
        const manifest = await (
          await context.request.get("/manifest.webmanifest")
        ).json();
        expect(manifest.display).toBe("standalone");
        for (const icon of manifest.icons)
          expect(
            (await context.request.get(icon.src)).headers()["content-type"],
          ).toContain("image/png");
        await expect(
          page.locator('link[rel="apple-touch-startup-image"]'),
        ).toHaveCount(4);
        await page.evaluate(() =>
          navigator.serviceWorker.ready.then(() => true),
        );
      } finally {
        await context.close();
      }
    },
  );
}

test("the standalone display path keeps the same five destinations and install status", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  // Exercise the signal exposed by an iOS home-screen launch.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "standalone", { value: true, configurable: true });
  });
  await page.goto("/");
  const navigation = page.getByRole("navigation", { name: "Mobile navigation" });
  await expect(navigation.getByRole("link")).toHaveText(["Home", "Learn", "Market", "Coach", "More"]);
  await navigation.getByRole("link", { name: "More", exact: true }).click();
  await page.getByRole("link", { name: /Profile & settings/ }).click();
  await expect(page.getByText(/MarketQuest is installed|standalone app|App mode|Running as an installed app/i)).toBeVisible();
  await expect(page.getByRole("button", { name: "Install MarketQuest", exact: true })).toHaveCount(0);
});
