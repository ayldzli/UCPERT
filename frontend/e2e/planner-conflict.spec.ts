import fs from "node:fs";
import { expect, test } from "@playwright/test";
import { API_URL, PASSWORD, TEMPLATE_JSON, signIn, uniqueEmail } from "./helpers";

async function createPlanAndAddMismatchedSections(
  request: import("@playwright/test").APIRequestContext,
): Promise<{ token: string; planId: number }> {
  const email = uniqueEmail();
  const registered = await request.post(`${API_URL}/auth/register`, {
    data: { email, password: PASSWORD, full_name: "E2E Planner Tester" },
  });
  if (!registered.ok()) throw new Error(`register failed: ${registered.status()}`);

  const login = await request.post(`${API_URL}/auth/login`, {
    data: { email, password: PASSWORD },
  });
  if (!login.ok()) throw new Error(`login failed: ${login.status()}`);
  const { access_token: token } = (await login.json()) as { access_token: string };
  const headers = { Authorization: `Bearer ${token}` };

  const upload = await request.post(`${API_URL}/curriculum/upload`, {
    headers,
    multipart: {
      file: {
        name: "curriculum_template.json",
        mimeType: "application/json",
        buffer: fs.readFileSync(TEMPLATE_JSON),
      },
    },
  });
  if (!upload.ok()) throw new Error(`upload failed: ${upload.status()}`);

  const plan = await request.post(`${API_URL}/plans`, {
    headers,
    data: { semester: "Fall 2026" },
  });
  if (!plan.ok()) throw new Error(`plan failed: ${plan.status()}`);
  const { id: planId } = (await plan.json()) as { id: number };

  const found = await request.get(`${API_URL}/courses?q=MATH221`, { headers });
  if (!found.ok()) throw new Error(`course search failed: ${found.status()}`);
  const { items } = (await found.json()) as {
    items: { code: string; sections: { id: number; section: string }[] }[];
  };
  const math = items
    .find((course) => course.code === "MATH221")
    ?.sections.find((section) => section.section === "01");
  if (!math) throw new Error("MATH221 section 01 not found");
  const added = await request.post(`${API_URL}/plans/${planId}/sections`, {
    headers,
    data: { section_id: math.id, force: false },
  });
  if (!added.ok()) throw new Error(`add MATH221 failed: ${added.status()}`);
  return { token, planId };
}

test("TC-31: conflict flow adds, resolves, and removes classes", async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { token, planId } = await createPlanAndAddMismatchedSections(request);
  await signIn(page, token);
  await page.goto(`/planner?plan=${planId}`);

  await expect(page.getByText("Weekly schedule")).toBeVisible();
  await page.getByRole("searchbox", { name: "Search courses" }).fill("PSY101");
  await page.getByRole("button", { name: "Add PSY 101 section 01" }).click();
  const sheet = page.getByRole("dialog", { name: "Resolve a time conflict" });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByText(/overlap for 30 minutes on Tuesday and Thursday/)).toBeVisible();
  await sheet.getByRole("button", { name: "Add anyway" }).click();

  const conflictBanner = page.getByRole("alert").filter({ hasText: "course conflict" });
  await expect(conflictBanner).toContainText("1 course conflict");
  await expect(conflictBanner.locator("svg").first()).toBeVisible();

  const tuesday = page.getByRole("region", { name: "Tuesday, has a conflict" });
  await expect(tuesday).toContainText("Conflict");
  const conflictingBlock = tuesday.getByRole("button", { name: /PSY 101.*conflict/i });
  await expect(conflictingBlock).toHaveClass(/bg-conflict-bg/);
  await expect(conflictingBlock.locator('[data-testid="conflict-icon"]')).toBeVisible();

  await page.getByRole("button", { name: "Switch section to PSY 101 section 02" }).click();
  await expect(conflictBanner).toHaveCount(0);
  await expect(page.getByText("Conflict", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Draft plan", { exact: true }).first()).toBeVisible();

  await page
    .getByRole("button", { name: /^MATH 221 Calculus II.*Tuesday/ })
    .first()
    .click();
  await page.getByRole("button", { name: "Remove from plan" }).click();
  await expect(page.getByRole("button", { name: /^MATH 221 Calculus II.*Tuesday/ })).toHaveCount(0);
});

test("Step 34: register, upload, conflict switch, and add an AI elective", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });

  await page.goto("/register");
  await page.getByLabel("Full name").fill("E2E Step 34 Tester");
  await page.getByLabel("Email").fill(uniqueEmail("step34"));
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/upload$/);

  await page.getByLabel(/Choose a curriculum file/).setInputFiles(TEMPLATE_JSON);
  await page.getByRole("button", { name: "Upload" }).click();
  await expect(
    page.getByText("Curriculum validated – 12 courses (Computer Engineering (B.Sc.))"),
  ).toBeVisible();

  await page.getByRole("link", { name: "Go to planner" }).click();
  await expect(page.getByRole("heading", { name: "Create your plan" })).toBeVisible();
  await page.getByRole("button", { name: "Create plan" }).click();
  await expect(page.getByText("Weekly schedule")).toBeVisible();

  const search = page.getByRole("searchbox", { name: "Search courses" });
  await search.fill("MATH221");
  await page.getByRole("button", { name: "Add MATH 221 section 01" }).click();
  await expect(page.getByRole("region", { name: "Tuesday" })).toContainText("MATH 221");

  await search.fill("PSY101");
  await page.getByRole("button", { name: "Add PSY 101 section 01" }).click();
  const sheet = page.getByRole("dialog", { name: "Resolve a time conflict" });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByText(/overlap for 30 minutes on Tuesday and Thursday/)).toBeVisible();

  await sheet.getByRole("button", { name: "Switch section to PSY 101 section 02" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "course conflict" })).toHaveCount(0);
  await expect(page.getByText("Draft plan", { exact: true }).first()).toBeVisible();

  await page.getByRole("button", { name: "AI", exact: true }).click();
  await expect(page.getByText("CS 318 · Logic Programming")).toBeVisible();
  await page.getByRole("button", { name: "Add elective CS 318 section 01" }).click();

  const friday = page.getByRole("region", { name: "Friday" });
  await expect(friday).toContainText("CS 318");
  await expect(friday).toContainText("Logic Programming");
});
