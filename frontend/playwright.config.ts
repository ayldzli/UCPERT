import { defineConfig, devices } from "@playwright/test";

const phoneTests = /(smoke|mobile)\.spec\.ts/;

export default defineConfig({
  testDir: "e2e",
  reporter: [["list"], ["html", { open: "never" }]],
  use: { baseURL: "http://localhost:3000", trace: "on-first-retry" },
  webServer: {
    command: "npm run dev",
    url: "http://localhost:3000",
    reuseExistingServer: true,
  },
  projects: [
    // Full flows + accessibility on a desktop browser.
    { name: "chromium", use: { ...devices["Desktop Chrome"] }, testIgnore: /mobile\.spec\.ts/ },
    // TC-32 mobile layout on two phone sizes. The iPhone 13 (390 px, closest to the design's
    // 393 px) is emulated in Chromium so only one browser has to be installed.
    { name: "mobile", use: { ...devices["Pixel 7"] }, testMatch: phoneTests },
    {
      name: "iphone",
      use: { ...devices["iPhone 13"], defaultBrowserType: "chromium" },
      testMatch: phoneTests,
    },
  ],
});
