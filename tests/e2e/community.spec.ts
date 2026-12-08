import { test, expect } from "@playwright/test";
test("two learners share a private quiz and simulated budget, and can revoke access", async ({
  browser,
  baseURL,
}) => {
  const first = await browser.newContext({ baseURL }),
    second = await browser.newContext({ baseURL });
  try {
    for (const [context, name] of [
      [first, "Asha"],
      [second, "Dev"],
    ] as const) {
      await context.request.post("/api/game", { data: { op: "state" } });
      expect(
        (
          await context.request.post("/api/game", {
            data: {
              op: "profile",
              data: {
                name,
                adult: true,
                share: true,
                minutes: "20",
                remind: false,
                reminder: "18:00",
                topics: "",
                goal: "Budgeting",
                avatar: "Compass",
                assessment: "essentials",
                level: "Beginner",
              },
            },
          })
        ).ok(),
      ).toBe(true);
    }
    const owner = await first.newPage(),
      guest = await second.newPage();
    await owner.goto("/friends");
    await owner.getByLabel("League name").fill("Study partners");
    await owner
      .getByRole("button", { name: "Create league", exact: true })
      .click();
    await owner.getByRole("button", { name: "Share private invitation" }).click();
    const link = await owner.getByRole("textbox", { name: "Shareable link" }).inputValue();
    await guest.goto(link);
    await expect(guest.getByLabel("Invitation code")).toHaveValue(/[a-f0-9]{32}/);
    expect(new URL(guest.url()).hash).toBe("");
    await guest
      .getByRole("button", { name: "Join league", exact: true })
      .click();
    await guest.getByText(/Weekly group quiz · 0 participants/).click();
    await guest.locator(".group-tasks .answers button").first().click();
    await expect(
      guest.getByText(/Weekly group quiz · 1 participants?/),
    ).toBeVisible();
    await guest.getByText("Collaborative allowance simulation").click();
    await guest.getByRole("button", { name: "Contribute plan" }).click();
    await expect(guest.getByText(/Group average from 1 plans?/)).toBeVisible();
    await owner.reload();
    await expect(
      owner.locator(".quickrow").filter({ hasText: "Dev" }),
    ).toBeVisible();
    await owner.getByRole("button", { name: "Remove", exact: true }).click();
    await guest.reload();
    await expect(
      guest.getByRole("heading", { name: "Join with an invitation" }),
    ).toBeVisible();
    await expect(
      guest.getByRole("heading", { name: "Study partners" }),
    ).toHaveCount(0);
  } finally {
    await first.close();
    await second.close();
  }
});
test("offline navigation serves only the public field guide", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "Start learning" }),
  ).toBeVisible();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller)
      await new Promise<void>((r) =>
        navigator.serviceWorker.addEventListener(
          "controllerchange",
          () => r(),
          { once: true },
        ),
      );
  });
  await context.setOffline(true);
  await page.goto("/learn");
  await expect(
    page.getByRole("heading", { name: "Offline field guide" }),
  ).toBeVisible();
  const paths = await page.evaluate(async () => {
    const keys = await caches.keys();
    const urls: string[] = [];
    for (const key of keys) {
      for (const req of await (await caches.open(key)).keys())
        urls.push(new URL(req.url).pathname);
    }
    return urls;
  });
  expect(paths).toContain("/offline.html");
  expect(paths.every((p) => !p.startsWith("/api/"))).toBe(true);
  await context.setOffline(false);
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Start learning" })).toBeVisible();
  const session = (await context.cookies()).find(({ name }) => name === "mq_session");
  expect(session).toBeDefined();
  await page.evaluate(async () => {
    await caches.open("marketquest-public-guide-old-fixture");
    const registration = await navigator.serviceWorker.getRegistration();
    await registration?.unregister();
  });
  await page.reload();
  await expect.poll(() => page.evaluate(async () => (await caches.keys()).includes("marketquest-public-guide-old-fixture"))).toBe(false);
  expect((await context.cookies()).find(({ name }) => name === "mq_session")?.value).toBe(session?.value);
});
test("learner cannot open the admin queue, submit oversized bodies or change someone else’s order", async ({
  request,
}) => {
  await request.post("/api/game", { data: { op: "state" } });
  expect(
    (
      await request.post("/api/game", {
        data: { op: "admin", data: { action: "list" } },
      })
    ).status(),
  ).toBe(403);
  expect(
    (
      await request.post("/api/game", {
        data: { op: "journal", data: "x".repeat(8192) },
      })
    ).status(),
  ).toBe(413);
  expect(
    (
      await request.post("/api/game", {
        data: { op: "cancel", data: "44ab2bfc-b91f-4263-8c49-611a2080ee41" },
      })
    ).status(),
  ).toBe(400);
});
