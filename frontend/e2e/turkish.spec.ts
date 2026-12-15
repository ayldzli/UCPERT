import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { createConflictPlan, createStudent, signIn } from "./helpers";

/** Beyond the SRS: Turkish interface. Same checks as English: axe and no sideways scroll on a phone. */

async function expectCleanPage(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations
      .filter((v) => v.impact === "serious" || v.impact === "critical")
      .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`),
  ).toEqual([]);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(overflow, "page scrolls sideways").toBe(false);
}

test("the language switch turns the app Turkish and it stays after a reload", async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Log in" })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "TR – Türkçe" }).click();
  await expect(page.getByRole("heading", { name: "Giriş yap" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "tr");
  await page.reload();
  await expect(page.getByRole("heading", { name: "Giriş yap" })).toBeVisible();
  await expectCleanPage(page);
  await page.getByRole("button", { name: "EN – English" }).click();
  await expect(page.getByRole("heading", { name: "Log in" })).toBeVisible();
});

test("Turkish planner, courses and curriculum pages work on a phone", async ({ page, request }) => {
  const { token } = await createStudent(request, { withCurriculum: true });
  const planId = await createConflictPlan(request, token);
  await page.addInitScript(() => window.localStorage.setItem("ucpert_lang", "tr"));
  await signIn(page, token);
  await page.setViewportSize({ width: 393, height: 852 });

  await page.goto(`/planner?plan=${planId}`);
  await expect(page.getByRole("heading", { name: "Döneminizi oluşturun" })).toBeVisible();
  await expect(page.getByText("1 ders çakışması · 2 çakışan ders saati")).toBeVisible();
  await expect(
    page.getByText(/MATH 221 ve PSY 101 Sal & Per, 10:30–11:00 saatlerinde/),
  ).toBeVisible();
  await expectCleanPage(page);

  await page.goto("/courses");
  await expect(page.getByText("12 ders mevcut")).toBeVisible();
  await expectCleanPage(page);

  await page.goto("/upload");
  await expect(page.getByRole("heading", { name: "Müfredatınızı yükleyin" })).toBeVisible();
  await expectCleanPage(page);
});
