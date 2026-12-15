import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { createConflictPlan, createStudent, signIn } from "./helpers";

/** Beyond the SRS: "Make me a timetable" fixes the MATH221 / PSY101 clash by choosing PSY101-02. */
test("the timetable generator replaces a clashing plan with one without overlaps", async ({
  page,
  request,
}) => {
  const { token } = await createStudent(request, { withCurriculum: true });
  const planId = await createConflictPlan(request, token);
  await signIn(page, token);
  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto(`/planner?plan=${planId}`);
  await expect(page.getByText(/1 course conflict/)).toBeVisible();

  await page.getByRole("button", { name: "Make me a timetable" }).click();
  const sheet = page.getByRole("dialog", { name: "Make me a timetable" });
  const chosen = sheet.getByRole("list", { name: "Chosen courses" });
  await expect(chosen.getByText("MATH 221")).toBeVisible();
  await expect(chosen.getByText("PSY 101")).toBeVisible();

  await sheet.getByRole("button", { name: "Fri" }).click();
  await sheet.getByRole("button", { name: "Find timetables" }).click();
  const option = sheet.getByRole("article", { name: "Option 1" });
  await expect(option.getByText(/PSY 101-02/)).toBeVisible();
  // PSY101-02 meets on Fridays, so the only option says it breaks that wish.
  await expect(option.getByText("PSY101: class on Fri, which you wanted free")).toBeVisible();

  const scan = await new AxeBuilder({ page }).include('[role="dialog"]').analyze();
  expect(scan.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(overflow, "page scrolls sideways").toBe(false);

  await option.getByRole("button", { name: "Use option 1" }).click();
  await expect(sheet).toBeHidden();
  await expect(page.getByText(/1 course conflict/)).toBeHidden();
  await expect(page.getByRole("status").filter({ hasText: "All changes saved" })).toBeVisible();
});
