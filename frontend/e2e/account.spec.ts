import { expect, test } from "@playwright/test";
import { API_URL, PASSWORD, createConflictPlan, createStudent, signIn } from "./helpers";

/** Beyond the SRS: the account and plan buttons for backend features that had no screen. */
test("rename and delete a plan", async ({ page, request }) => {
  const { token } = await createStudent(request, { withCurriculum: true });
  const planId = await createConflictPlan(request, token);
  await signIn(page, token);
  await page.goto(`/planner?plan=${planId}`);

  await page.getByRole("button", { name: "Plan options" }).click();
  await page.getByRole("menuitem", { name: "Rename plan" }).click();
  await page.getByLabel("Plan name").fill("Spring 2027");
  await page.getByRole("button", { name: "Rename" }).click();
  await expect(page.getByLabel("Semester plan")).toHaveValue(String(planId));
  await expect(page.getByRole("option", { name: "Spring 2027" })).toHaveCount(1);

  await page.getByRole("button", { name: "Plan options" }).click();
  await page.getByRole("menuitem", { name: "Delete plan" }).click();
  await page.getByRole("button", { name: "Delete plan" }).click();
  // no plan left: the planner offers to create one
  await expect(page.getByRole("heading", { name: "Create your plan" })).toBeVisible();
});

test("change password: the new one works, the old one does not", async ({ page, request }) => {
  const { token, email } = await createStudent(request);
  await signIn(page, token);
  await page.goto("/upload");
  await page.getByRole("button", { name: /E2E Tester/ }).click();
  await page.getByRole("menuitem", { name: "Change password" }).click();
  await page.getByLabel("Current password").fill(PASSWORD);
  await page.getByLabel("New password", { exact: true }).fill("Brand-New-Pass-77");
  await page.getByLabel("New password again").fill("Brand-New-Pass-77");
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByRole("dialog", { name: "Password changed" })).toBeVisible();

  const oldLogin = await request.post(`${API_URL}/auth/login`, {
    data: { email, password: PASSWORD },
  });
  expect(oldLogin.status()).toBe(401);
  const newLogin = await request.post(`${API_URL}/auth/login`, {
    data: { email, password: "Brand-New-Pass-77" },
  });
  expect(newLogin.status()).toBe(200);
});
