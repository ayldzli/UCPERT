import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { createConflictPlan, createStudent, signIn } from "./helpers";

/** Zero serious or critical axe violations on every page. */
async function seriousViolations(page: import("@playwright/test").Page) {
  const results = await new AxeBuilder({ page }).analyze();
  return results.violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`);
}

test("/login has no serious accessibility violations", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Log in" })).toBeVisible();
  expect(await seriousViolations(page)).toEqual([]);
});

test("/register has no serious accessibility violations", async ({ page }) => {
  await page.goto("/register");
  await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
  expect(await seriousViolations(page)).toEqual([]);
});

test("/register with field errors has no serious accessibility violations", async ({ page }) => {
  await page.goto("/register");
  await page.getByLabel("Full name").fill("E2E Tester");
  await page.getByLabel("Email").fill("not-an-email");
  await page.getByLabel("Password").fill("123");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Enter a valid email address.")).toBeVisible();
  expect(await seriousViolations(page)).toEqual([]);
});

test("/upload has no serious accessibility violations", async ({ page, request }) => {
  const { token } = await createStudent(request, { withCurriculum: true });
  await signIn(page, token);
  await page.goto("/upload");
  await expect(page.getByText("Active curriculum")).toBeVisible();
  await expect(page.getByText("curriculum_template.json", { exact: true })).toBeVisible();
  expect(await seriousViolations(page)).toEqual([]);
});

test("/courses has no serious accessibility violations", async ({ page, request }) => {
  const { token } = await createStudent(request, { withCurriculum: true });
  await signIn(page, token);
  await page.goto("/courses");
  await expect(page.getByText("12 courses available")).toBeVisible();
  expect(await seriousViolations(page)).toEqual([]);
});

test("/planner with a conflict has no serious accessibility violations", async ({
  page,
  request,
}) => {
  const { token } = await createStudent(request, { withCurriculum: true });
  const planId = await createConflictPlan(request, token);
  await signIn(page, token);
  await page.goto(`/planner?plan=${planId}`);
  await expect(page.getByText("1 course conflict")).toBeVisible();
  expect(await seriousViolations(page)).toEqual([]);
});

test("the not-found page has no serious accessibility violations", async ({ page }) => {
  await page.goto("/no-such-page");
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  expect(await seriousViolations(page)).toEqual([]);
});
