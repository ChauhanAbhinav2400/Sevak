import { test, expect } from "@playwright/test";
test("homepage, language switching and every primary entry point", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(page.locator(".context-line span")).not.toContainText(
    "नजीबाबाद",
  );
  await expect(
    page.getByRole("heading", { name: "शहर का सामान, गाँव तक आसान।" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "English", exact: true }).click();
  await expect(
    page.getByText("Set a location to see nearby options"),
  ).toBeVisible();
  await expect(page.getByText("Market hub · Najibabad")).toHaveCount(0);
  await expect(
    page.getByRole("heading", {
      name: "Bringing the city closer to your village.",
    }),
  ).toBeVisible();
  await page.screenshot({
    path: ".local/" + info.project.name + "-home.png",
    fullPage: true,
  });
  for (const [url, title] of [
    ["/bazaar", "Local Bazaar"],
    ["/rides", "Find a ride"],
    ["/delivery", "Get delivery"],
    ["/publish", "Post a ride"],
    ["/activity", "Activity"],
    ["/profile", "Your profile"],
  ]) {
    await page.goto(url);
    await expect(
      page.getByRole("heading", { name: title, exact: true }).first(),
    ).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    );
    expect(overflow).toBe(false);
  }
  expect(errors).toEqual([]);
});
test("offline page and manifest are served", async ({ request }) => {
  const manifest = await request.get("/manifest.webmanifest");
  expect(manifest.ok()).toBeTruthy();
  expect((await manifest.json()).name).toBe("SEVAK (सेवक)");
  const offline = await request.get("/offline.html");
  expect(offline.ok()).toBeTruthy();
  expect(await offline.text()).toContain("आप अभी ऑफ़लाइन हैं");
});
