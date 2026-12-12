import { test, expect } from "@playwright/test";
test("demo customer signs in and views persisted orders and rides", async ({
  page,
}) => {
  test.setTimeout(60000);
  test.skip(process.env.E2E_DEMO !== "true", "Requires the seeded demo build");
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem("sevak-language", "en"));
  await page.goto("/profile");
  await page.getByRole("button", { name: "Password", exact: true }).click();
  await page.getByLabel("Indian mobile number").fill("9000000101");
  await page.getByLabel("Password", { exact: true }).fill("SevakDemo2026!");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Account details", exact: true }),
  ).toBeVisible({ timeout: 15000 });
  await expect(page.getByLabel("Your name")).toHaveValue("Demo Customer");
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "In progress" })).toBeVisible({
    timeout: 12000,
  });
  await page.goto("/activity");
  await expect(page.getByText(/fan belt/i).first()).toBeVisible();
  await page.goto("/rides");
  await expect(
    page.getByRole("heading", { name: /Najibabad → Jalalabad/ }).first(),
  ).toBeVisible();
  await page.goto("/bazaar");
  await page.getByRole("heading", { name: "Demo Kisan Tractor Parts" }).click();
  await expect(
    page.getByRole("heading", { name: "Place an order" }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});
