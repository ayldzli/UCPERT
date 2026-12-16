import { defineConfig, devices } from "@playwright/test";

const phoneTests = /(smoke|mobile|zz-diag)\.spec\.ts/;
// NFR-COM-01/03: Firefox and Safari (WebKit) too. They run in CI, or locally with ALL_BROWSERS=1 after
// `npx playwright install firefox webkit` – so a laptop with only Chromium can still run `npm run e2e`.
const allBrowsers = Boolean(process.env.CI || process.env.ALL_BROWSERS);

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
    ...(allBrowsers
      ? [
          {
            name: "firefox",
            use: { ...devices["Desktop Firefox"] },
            testIgnore: /mobile\.spec\.ts/,
          },
          { name: "webkit", use: { ...devices["Desktop Safari"] }, testIgnore: /mobile\.spec\.ts/ },
          // The real iPhone engine: Safari's WebKit at 390 px.
          { name: "iphone-safari", use: { ...devices["iPhone 13"] }, testMatch: phoneTests },
        ]
      : []),
  ],
});
