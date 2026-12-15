import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { createConflictPlan, createStudent, signIn } from "./helpers";

/** Beyond the design: dark mode. Every page keeps zero serious axe violations (colour contrast included). */

async function seriousViolations(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  return results.violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`);
}

async function useDark(page: Page) {
  await page.addInitScript(() => window.localStorage.setItem("ucpert_theme", "dark"));
}

test("the toggle switches the theme and it is kept after a reload", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/login");
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-theme", "light");
  await page.getByRole("button", { name: "Theme: System. Switch to Light" }).click();
  await page.getByRole("button", { name: "Theme: Light. Switch to Dark" }).click();
  await expect(html).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(html).toHaveAttribute("data-theme", "dark");
  await expect(page.getByRole("button", { name: "Theme: Dark. Switch to System" })).toBeVisible();
});

test("System follows the device", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/login");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.waitForLoadState("networkidle"); // the live listener exists once the page has hydrated
  await page.emulateMedia({ colorScheme: "light" });
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
});

test("dark /login and /register have no serious accessibility violations", async ({ page }) => {
  await useDark(page);
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Log in" })).toBeVisible();
  expect(await seriousViolations(page)).toEqual([]);
  await page.goto("/register");
  await page.getByLabel("Full name").fill("E2E Tester");
  await page.getByLabel("Email").fill("not-an-email");
  await page.getByLabel("Password").fill("123");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Enter a valid email address.")).toBeVisible();
  expect(await seriousViolations(page)).toEqual([]);
});

test("dark /upload and /courses have no serious accessibility violations", async ({
  page,
  request,
}) => {
  const { token } = await createStudent(request, { withCurriculum: true });
  await useDark(page);
  await signIn(page, token);
  await page.goto("/upload");
  await expect(page.getByText("curriculum_template.json")).toBeVisible();
  expect(await seriousViolations(page)).toEqual([]);
  await page.goto("/courses");
  await expect(page.getByText("12 courses available")).toBeVisible();
  expect(await seriousViolations(page)).toEqual([]);
});

test("dark /planner with a conflict has no serious accessibility violations", async ({
  page,
  request,
}) => {
  const { token } = await createStudent(request, { withCurriculum: true });
  const planId = await createConflictPlan(request, token);
  await useDark(page);
  await signIn(page, token);
  for (const width of [393, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/planner?plan=${planId}`);
    await expect(page.getByText("1 course conflict")).toBeVisible();
    expect(await seriousViolations(page)).toEqual([]);
  }
  await page.getByRole("button", { name: "List" }).click();
  expect(await seriousViolations(page)).toEqual([]);
});
