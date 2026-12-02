import { test, expect, devices } from "@playwright/test";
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
