import { test, expect } from "@playwright/test";

for (const [level, width, index] of [
  ["Foundation", 375, 0],
  ["Practice", 768, 7],
  ["Expert", 1440, 4],
] as const) {
  test(
    "Fictional decisions and account isolation · " + level,
    async ({ page }, info) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/market");
      await expect(page.getByText(/Fictional bid/).first()).toBeVisible();
      const account = async () => {
        const { state } = await (
          await page.request.post("/api/game", { data: { op: "state" } })
        ).json();
        return [state.wallet, state.xp, state.orders, state.holdings];
      };
      const before = await account();
      expect(before[0].cash).toBeGreaterThan(0);
      const capture = async (name: string) => {
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth),
        ).toBeLessThanOrEqual(width);
        await page.screenshot({
          path: info.outputPath(level + "-" + name + ".png"),
        });
      };
      await capture("market");
      const lab = page.getByText("Market Learning Lab", { exact: true });
      await lab.click();
      await page.getByLabel("Explanation level").selectOption(level);
      await page.getByLabel(/Illustrative order/).press("End");
      await expect(page.getByText(/150 shares/).first()).toBeVisible();
      await lab.evaluate((el) => el.scrollIntoView({ block: "start" }));
      await capture("lab");
      await lab.click();
      const replay = page.getByText("Market Replay", { exact: true });
      await replay.click();
      await page.getByLabel("Replay scenario").selectOption(String(index));
      await page.getByRole("button", { name: "Start replay" }).click();
      for (let step = 1; step <= 6; step++) {
        const button = page.getByRole("button", { name: "Hold", exact: true });
        await expect(button).toBeDisabled();
        await page
          .getByLabel(/Why make this decision/)
          .fill(
            [
              "Consider fixed rent when demand drops",
              "The spread could consume a small gain",
              "Contracts may already be priced in",
            ][index === 0 ? 0 : index === 7 ? 1 : 2],
          );
        await button.click();
        await expect(
          page.getByText("Decision " + step + " of 6", { exact: false }),
        ).toBeVisible();
        if (step === 3) {
          await replay.evaluate((el) => el.scrollIntoView({ block: "start" }));
          await capture("replay");
        }
      }
      await expect(page.getByText(/Replay complete/)).toBeVisible();
      expect(await account()).toEqual(before);
      await page.getByRole("button", { name: "Ask Coach about PRSM" }).click();
      await page
        .getByRole("button", { name: "Ask Coach", exact: true })
        .click();
      await expect(
        page.locator(".mentor-history article").last(),
      ).toContainText(/announcement/i);
      await capture("coach");
    },
  );
}
