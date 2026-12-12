import { defineConfig, devices } from "@playwright/test";
export default defineConfig({
  testDir: "tests/browser",
  timeout: 30000,
  use: {
    baseURL: process.env.E2E_BASE_URL || "http://localhost:3000",
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "mobile",
      use: {
        ...devices["Pixel 7"],
        channel: process.env.PLAYWRIGHT_CHANNEL || "msedge",
      },
    },
    {
      name: "desktop",
      use: {
        viewport: { width: 1440, height: 1000 },
        channel: process.env.PLAYWRIGHT_CHANNEL || "msedge",
      },
    },
  ],
  reporter: "list",
});
