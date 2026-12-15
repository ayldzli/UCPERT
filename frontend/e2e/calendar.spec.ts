import { expect, test } from "@playwright/test";
import { createConflictPlan, createStudent, signIn } from "./helpers";

/** Beyond the SRS: a plan's calendar subscription link, read the way a calendar app reads it (no login). */
test("a student makes a calendar subscription link that serves the plan", async ({
  page,
  request,
}) => {
  const { token } = await createStudent(request, { withCurriculum: true });
  const planId = await createConflictPlan(request, token);
  await signIn(page, token);
  await page.goto(`/planner?plan=${planId}`);

  await page.getByRole("button", { name: "Export plan" }).click();
  await page.getByRole("menuitem", { name: "Subscribe in a calendar app" }).click();
  const dialog = page.getByRole("dialog", { name: "Calendar subscription" });
  await dialog.getByLabel("Weeks").fill("10");
  await dialog.getByRole("button", { name: "Make subscription link" }).click();

  const url = await dialog.getByLabel("Subscription link").inputValue();
  expect(url).toMatch(/\/calendar\/[A-Za-z0-9_-]+\.ics$/);
  await expect(dialog.getByText("Google Calendar can’t reach this link yet")).toBeVisible();

  const feed = await request.get(url); // no Authorization header, like Google Calendar
  expect(feed.status()).toBe(200);
  expect(feed.headers()["content-type"]).toContain("text/calendar");
  const ics = await feed.text();
  expect(ics).toContain("BEGIN:VCALENDAR");
  expect(ics).toContain("MATH");

  // closing and reopening never shows the link again
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Export plan" }).click();
  await page.getByRole("menuitem", { name: "Subscribe in a calendar app" }).click();
  await expect(dialog.getByText(/This plan has a subscription link/)).toBeVisible();
  await expect(dialog.getByLabel("Subscription link")).toHaveCount(0);

  await dialog.getByRole("button", { name: "Stop sharing" }).click();
  await expect(dialog.getByRole("button", { name: "Make subscription link" })).toBeVisible();
  expect((await request.get(url)).status()).toBe(404);
});
