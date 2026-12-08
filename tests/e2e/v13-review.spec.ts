import { devices, expect, test } from "@playwright/test";

for (const mobile of [false, true]) {
  test(
    (mobile ? "mobile" : "desktop") +
      " learns with the atlas and adventure without moving XP or wallet",
    async ({ browser, baseURL }, info) => {
      const context = await browser.newContext(
        mobile
          ? { ...devices["Pixel 7"], baseURL }
          : { baseURL, viewport: { width: 1370, height: 900 } },
      );
      try {
        const page = await context.newPage();
        const state = async () =>
          (
            await (
              await context.request.post("/api/game", { data: { op: "state" } })
            ).json()
          ).state;
        await page.goto("/");
        await expect(
          page.getByRole("heading", { name: "Today’s learning plan" }),
        ).toBeVisible();
        const before = await state();
        await expect(
          page.getByText("Your first learning mission.", { exact: true }),
        ).toBeVisible();
        await page.screenshot({ path: info.outputPath("home-dark.png") });
        await page.goto("/learn");
        await page
          .getByText("Explore the 12-world map", { exact: true })
          .click();
        const map = page.getByRole("navigation", { name: "Academy world map" });
        await expect(map.getByRole("button")).toHaveCount(12);
        await page.screenshot({ path: info.outputPath("atlas-dark.png") });
        await map.getByRole("button", { name: "Stock City" }).click();
        await expect(
          page.getByRole("button", { name: /Company ownership/ }),
        ).toBeVisible();
        await page.goto("/quests");
        await page.getByLabel("Choose an adventure").selectOption("borrowing");
        await page
          .getByRole("button", { name: "Start adventure", exact: true })
          .click();
        const adventure = page.getByRole("dialog", {
          name: "Compare two loans",
        });
        await adventure
          .getByRole("button", { name: "Plan A", exact: true })
          .click();
        await expect(adventure.getByRole("status")).toContainText("₹1,800");
        await page.screenshot({ path: info.outputPath("adventure-dark.png") });
        await adventure
          .getByRole("button", { name: "Continue", exact: true })
          .click();
        await adventure
          .getByRole("button", { name: "Keep the current loan" })
          .click();
        await adventure
          .getByRole("button", { name: "Continue", exact: true })
          .click();
        await expect(
          adventure.getByText("2 of 2 decisions", { exact: false }),
        ).toBeVisible();
        await adventure.getByRole("button", { name: "Back to quests" }).click();
        const after = await state();
        expect(after.xp).toBe(before.xp);
        expect(after.wallet).toEqual(before.wallet);
        expect(after.mastery).toEqual(before.mastery);

        await page
          .getByText("Compare simple and compound interest", { exact: true })
          .click();
        for (const [name, value] of [
          ["Years", "2"],
          ["Annual rate", "10"],
        ]) {
          const range = page.getByRole("slider", { name: new RegExp(name) });
          await range.fill(value);
        }
        await expect(
          page.getByRole("table", {
            name: "Illustrated ending balances in rupees",
          }),
        ).toContainText("₹12,100");
        await page.goto("/profile");
        await page.getByRole("button", { name: "Use light mode" }).click();
        await page.goto("/more");
        await page
          .getByRole("button", { name: "Share MarketQuest", exact: true })
          .click();
        const share = page.getByRole("dialog", { name: "Share MarketQuest" });
        await expect(
          share.getByRole("textbox", { name: "Shareable link" }),
        ).toHaveValue("https://marketquest-two.vercel.app/");
        await share.getByRole("button", { name: "Show QR code" }).click();
        await expect(share.getByRole("img", { name: /QR code/ })).toBeVisible();
        await page.screenshot({ path: info.outputPath("sharing-light.png") });
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBe(true);
      } finally {
        await context.close();
      }
    },
  );
}
