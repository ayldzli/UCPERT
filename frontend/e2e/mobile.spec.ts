import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { createConflictPlan, createStudent, signIn } from "./helpers";

/** TC-32: the design is mobile-first, so every page must work on a phone without sideways scrolling. */

async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(overflow, "page scrolls sideways").toBe(false);
}

async function expectFullyVisible(page: Page, locator: ReturnType<Page["getByRole"]>) {
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  const width = await page.evaluate(() => window.innerWidth);
  expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(width);
}

async function expectTappableTabs(page: Page) {
  const tabs = page.getByRole("navigation", { name: "Main" }).getByRole("link");
  await expect(tabs).toHaveCount(3);
  for (const tab of await tabs.all()) {
    await expect(tab).toBeVisible();
    const box = await tab.boundingBox();
    expect(box!.height, "tap target ≥ 44 px").toBeGreaterThanOrEqual(44);
  }
}

test("login page fits the phone and its button is reachable", async ({ page }, testInfo) => {
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Log in" })).toBeVisible();
  await expectNoHorizontalScroll(page);
  await expectFullyVisible(page, page.getByRole("button", { name: "Log in" }));
  await page.screenshot({ path: testInfo.outputPath("login.png"), fullPage: true });
});

test("register page fits the phone", async ({ page }, testInfo) => {
  await page.goto("/register");
  await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
  await expectNoHorizontalScroll(page);
  await expectFullyVisible(page, page.getByRole("button", { name: "Create account" }));
  await page.screenshot({ path: testInfo.outputPath("register.png"), fullPage: true });
});

test("upload page: tabs tappable, button visible, no sideways scroll", async ({
  page,
  request,
}, testInfo) => {
  const { token } = await createStudent(request, { withCurriculum: true });
  await signIn(page, token);
  await page.goto("/upload");
  await expect(page.getByRole("heading", { name: "Upload your curriculum" })).toBeVisible();
  await expectTappableTabs(page);
  await expectNoHorizontalScroll(page);
  await expectFullyVisible(page, page.getByRole("button", { name: "Upload" }));
  await page.screenshot({ path: testInfo.outputPath("upload.png"), fullPage: true });
});

test("courses page: tabs tappable, filters reachable, no sideways scroll", async ({
  page,
  request,
}, testInfo) => {
  const { token } = await createStudent(request, { withCurriculum: true });
  await signIn(page, token);
  await page.goto("/courses");
  await expect(page.getByText("12 courses available")).toBeVisible();
  await expectTappableTabs(page);
  await expectNoHorizontalScroll(page);
  await expectFullyVisible(page, page.getByRole("button", { name: "Open seats" }));
  await expectFullyVisible(page, page.getByLabel("Search name or course code"));
  await page.screenshot({ path: testInfo.outputPath("courses.png"), fullPage: true });
});

test("planner: no sideways scroll, Find courses one tap away", async ({
  page,
  request,
}, testInfo) => {
  const { token } = await createStudent(request, { withCurriculum: true });
  const planId = await createConflictPlan(request, token);
  await signIn(page, token);
  await page.goto(`/planner?plan=${planId}`);
  await expect(page.getByText("1 course conflict")).toBeVisible();
  await expectTappableTabs(page);
  await expectNoHorizontalScroll(page);
  await page.getByRole("link", { name: "Find courses" }).click();
  await expect(page.getByRole("searchbox", { name: "Search courses" })).toBeInViewport();
  await page.screenshot({ path: testInfo.outputPath("planner.png"), fullPage: true });
});
