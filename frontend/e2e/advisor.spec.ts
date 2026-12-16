import { expect, test } from "@playwright/test";
import { createAdvisor, createConflictPlan, createStudent, signIn } from "./helpers";

/**
 * TC-37-style flow for Frontend B Step 29: a student shares a plan, the advisor reviews it in their inbox, the student
 * sees "Reviewed" and the comment. Needs ADVISOR_REGISTRATION_CODE=e2e-advisor-code on the backend (CI sets it).
 */
test("student shares a plan, advisor reviews it, student sees the comment", async ({
  page,
  request,
}) => {
  const advisor = await createAdvisor(request);
  test.skip(!advisor, "Start the backend with ADVISOR_REGISTRATION_CODE=e2e-advisor-code.");
  const { token } = await createStudent(request, { withCurriculum: true });
  const planId = await createConflictPlan(request, token);

  // student shares
  await signIn(page, token);
  await page.goto(`/planner?plan=${planId}`);
  await page.getByRole("button", { name: "Review plan" }).click();
  const dialog = page.getByRole("dialog", { name: "Share with an advisor" });
  await dialog.getByLabel("Advisor’s email").fill(advisor!.email);
  await dialog.getByRole("button", { name: "Share plan" }).click();
  await expect(dialog.getByText(`Shared with ${advisor!.email}`)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByText("Shared", { exact: true }).first()).toBeVisible();

  // advisor reviews
  await signIn(page, advisor!.token);
  await page.goto("/advisor");
  await page.getByRole("link", { name: /E2E Tester/ }).click();
  await expect(page.getByText(/course conflict/)).toBeVisible();
  await page
    .getByLabel(/Comment for E2E Tester/)
    .fill("Move PSY101 to section 02, then it is fine.");
  await page.getByRole("button", { name: "Send review" }).click();
  await expect(page.getByText("Review sent")).toBeVisible();

  // student sees the review
  await signIn(page, token);
  await page.goto(`/planner?plan=${planId}`);
  await expect(page.getByText("Reviewed", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Move PSY101 to section 02, then it is fine.")).toBeVisible();
});
