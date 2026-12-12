import { expect, test } from "@playwright/test";
import sharp from "sharp";
test.describe.configure({ timeout: 60000 });
test.beforeEach(async ({ page }) => {
  test.skip(process.env.E2E_DEMO !== "true", "Seeded demo only");
  await page.addInitScript(() => localStorage.setItem("sevak-language", "en"));
});
test("village preference, category search and location filter", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Select your village" }).click();
  await page.getByLabel("Your village or locality").fill("Jala");
  await page.getByRole("button", { name: "Jalalabad", exact: true }).click();
  await page.getByRole("button", { name: "Use this location" }).click();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Jalalabad", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Farm supplies" }).click();
  await page.getByText("Verified shops · Location and hours").click();
  await page.getByLabel("Near a village or town").fill("Naji");
  await page.getByRole("button", { name: "Najibabad", exact: true }).click();
  await expect(page.getByText(/0.0 km/).first()).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Demo Kisan Tractor Parts" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Demo Grain Store" }),
  ).toHaveCount(0);
});
test("current GPS selection keeps a Raipur fix instead of picking a demo station", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({
    latitude: 21.2514,
    longitude: 81.6296,
    accuracy: 8,
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Select your village" }).click();
  await page.getByRole("button", { name: "Use current location" }).click();
  await expect(page.getByLabel("Your village or locality")).toHaveValue(
    "Current GPS position",
  );
  await expect(page.locator(".location-precision")).toContainText(
    "21.251400, 81.629600",
  );
  await page.getByRole("button", { name: "Use this location" }).click();
  await expect(
    page.getByRole("button", { name: "Current GPS position" }),
  ).toBeVisible();
  const nearbyShops = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return (
      url.pathname === "/api/bazaar/shops" &&
      url.searchParams.get("lon") === "81.6296" &&
      url.searchParams.get("lat") === "21.2514"
    );
  });
  await page.getByRole("link", { name: "Bazaar", exact: true }).click();
  await expect(page.getByLabel("Near a village or town")).toHaveValue(
    "Current GPS position",
  );
  await nearbyShops;
});
test("admin signs in and opens the moderation queue", async ({
  page,
}, info) => {
  await page.goto("/profile");
  await page.getByRole("button", { name: "Password", exact: true }).click();
  await page.getByLabel("Indian mobile number").fill("9000000104");
  await page.getByLabel("Password", { exact: true }).fill("SevakDemo2026!");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByRole("link", { name: "Administration", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Vehicle eligibility" }),
  ).toBeVisible({ timeout: 15000 });
  await expect(page.getByText(/DEMO-01/).first()).toBeVisible({
    timeout: 15000,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: ".local/" + info.project.name + "-admin.png",
    fullPage: true,
  });
});

test("seller can review an editable quote and reopen a verified listing", async ({
  page,
}) => {
  await page.goto("/profile");
  await page.getByRole("button", { name: "Password", exact: true }).click();
  await page.getByLabel("Indian mobile number").fill("9000000102");
  await page.getByLabel("Password", { exact: true }).fill("SevakDemo2026!");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Account details" }),
  ).toBeVisible({ timeout: 15000 });
  await page.goto("/activity");
  await expect(page.getByLabel("Item or alternative").first()).toBeVisible({
    timeout: 15000,
  });
  await expect(page.getByLabel(/Available quantity/).first()).toBeVisible();
  await page.goto("/register-shop");
  await page.getByRole("button", { name: "Edit", exact: true }).first().click();
  await expect(page.getByRole("heading", { name: "Edit shop" })).toBeVisible();
  await expect(page.getByLabel("Shop name")).toHaveValue(/Demo/);
  await expect(page.getByRole("button", { name: "Save draft" })).toBeEnabled();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("seller can publish a photographed product and shoppers can enlarge it", async ({
  page,
}) => {
  await page.goto("/profile");
  await page.getByRole("button", { name: "Password", exact: true }).click();
  await page.getByLabel("Indian mobile number").fill("9000000102");
  await page.getByLabel("Password", { exact: true }).fill("SevakDemo2026!");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Account details" }),
  ).toBeVisible({
    timeout: 15000,
  });
  await page.goto("/register-shop");
  await expect(page.getByRole("heading", { name: "My shops" })).toBeVisible({
    timeout: 15000,
  });
  await page.getByRole("button", { name: "Manage products" }).first().click();
  const soapName = "Demo soap " + test.info().project.name + " " + Date.now();
  await page.getByLabel("Product name").fill(soapName);
  await page
    .getByLabel("Short description")
    .fill("Photo of the item being offered.");
  await page.locator(".product-form input[type=file]").setInputFiles({
    name: "soap.png",
    mimeType: "image/png",
    buffer: await sharp({
      create: { width: 640, height: 480, channels: 3, background: "#dfc76a" },
    })
      .png()
      .toBuffer(),
  });
  await page.getByRole("button", { name: "Add product" }).click();
  await expect(page.getByText(soapName).first()).toBeVisible({
    timeout: 15000,
  });
  await page.goto("/shop/10000000-0000-4000-8000-000000000000");
  const photoButton = page
    .getByRole("button", {
      name: "Enlarge photo of " + soapName,
    })
    .first();
  await expect(photoButton).toBeVisible({ timeout: 15000 });
  const cardPhoto = photoButton.locator("img");
  await expect(cardPhoto).toHaveJSProperty("naturalWidth", 640);
  await photoButton.click();
  const dialog = page.getByRole("dialog", { name: soapName });
  await expect(dialog).toBeVisible();
  const largePhoto = dialog.locator("img");
  await expect(largePhoto).toHaveJSProperty("naturalWidth", 640);
  const cardSize = await cardPhoto.boundingBox();
  const largeSize = await largePhoto.boundingBox();
  expect(
    cardSize &&
      largeSize &&
      largeSize.width * largeSize.height > cardSize.width * cardSize.height,
    JSON.stringify({ cardSize, largeSize }),
  ).toBe(true);
});
