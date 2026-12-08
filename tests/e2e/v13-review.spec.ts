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

test("Connect device sends the selected categories only after browser permission", async ({
  page,
}) => {
  const subscription = {
    endpoint: "https://fcm.googleapis.com/fcm/send/browser-fixture",
    keys: { p256dh: "fixture-public-key", auth: "fixture-auth-key" },
  };
  await page.addInitScript((data) => {
    let permission: NotificationPermission = "default";
    Object.defineProperty(Notification, "permission", {
      get: () => permission,
    });
    Notification.requestPermission = async () => {
      permission = "granted";
      return permission;
    };
    const device = { endpoint: data.endpoint, toJSON: () => data };
    Object.defineProperty(navigator.serviceWorker, "getRegistration", {
      value: async () => ({
        active: {},
        pushManager: {
          getSubscription: async () => null,
          subscribe: async () => device,
        },
      }),
    });
  }, subscription);

  let connected = false;
  const explicitConnections: unknown[] = [];
  await page.route("**/api/game", async (route) => {
    const { op, data } = route.request().postDataJSON();
    if (op === "pushInfo") {
      await route.fulfill({
        json: {
          result: { key: "AQID", devices: Number(connected) },
          state: null,
        },
      });
    } else if (op === "pushConnect") {
      if (data.categories) explicitConnections.push(data);
      connected = true;
      const response = await route.fetch({
        postData: JSON.stringify({ op: "state" }),
      });
      const { state } = await response.json();
      await route.fulfill({
        json: {
          state: {
            ...state,
            devicePush: { enabled: true, categories: ["revision"] },
          },
          result: null,
        },
      });
    } else {
      await route.continue();
    }
  });

  await page.goto("/profile");
  await page.getByRole("button", { name: "Check device availability" }).click();
  await page
    .getByRole("checkbox", { name: "Due revision", exact: true })
    .check();
  await page
    .getByRole("checkbox", { name: "Daily mission", exact: true })
    .uncheck();
  const connect = page.getByRole("button", {
    name: "Connect device and save categories",
  });
  await connect.click();
  await expect(page.getByText(/Permission granted/)).toBeVisible();
  expect(explicitConnections).toEqual([]);
  await connect.click();
  await expect(
    page.getByText("1 connected device", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Test with the app closed" }),
  ).toBeEnabled();
  expect(explicitConnections).toEqual([
    { subscription, categories: ["revision"] },
  ]);
});

for (const width of [320, 1280]) {
  test(`notification categories align at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/profile");
    const categories = page.getByRole("group", {
      name: "Device notification categories",
    });
    await expect(categories.getByRole("checkbox")).toHaveCount(6);
    const positions = await categories
      .getByRole("checkbox")
      .evaluateAll((inputs) =>
        inputs.map((input) => {
          const checkbox = input.getBoundingClientRect();
          const label = input.closest("label")!;
          const row = label.getBoundingClientRect();
          const text = label.querySelector("span")!.getBoundingClientRect();
          return {
            left: checkbox.left,
            textLeft: text.left,
            centerDifference: Math.abs(
              (checkbox.top + checkbox.bottom - text.top - text.bottom) / 2,
            ),
            height: row.height,
          };
        }),
      );
    for (const item of positions) {
      expect(item.left).toBeCloseTo(positions[0].left);
      expect(item.textLeft).toBeCloseTo(positions[0].textLeft);
      expect(item.textLeft).toBeGreaterThan(item.left);
      expect(item.centerDifference).toBeLessThan(1);
      expect(item.height).toBeGreaterThanOrEqual(width < 820 ? 44 : 36);
    }
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
}
