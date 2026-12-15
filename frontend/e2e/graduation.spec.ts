import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { createConflictPlan, createStudent, signIn } from "./helpers";

/** Beyond the SRS: graduation progress on the Curriculum page, from the sample template's graduation block. */
test("graduation progress shows the sample's credits and counts a plan", async ({
  page,
  request,
}) => {
  const { token } = await createStudent(request, { withCurriculum: true });
  await createConflictPlan(request, token); // MATH221 + PSY101-01
  await signIn(page, token);
  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto("/upload");

  const card = page.getByRole("main");
  await expect(card.getByText("11 of 34")).toBeVisible();
  await expect(card.getByText("3 of 7 done")).toBeVisible();
  await expect(card.getByRole("listitem").filter({ hasText: "MATH 121" })).toContainText(
    "Done (CC)",
  );

  await card.getByLabel("Count plan").selectOption({ label: "Fall 2026" });
  await expect(card.getByText(/\+7 in plan/)).toBeVisible(); // MATH221 (4) + PSY101 (3)
  await expect(card.getByRole("listitem").filter({ hasText: "MATH 221" })).toContainText("In plan");

  const scan = await new AxeBuilder({ page }).analyze();
  expect(scan.violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual(
    [],
  );
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(overflow, "page scrolls sideways").toBe(false);
});
