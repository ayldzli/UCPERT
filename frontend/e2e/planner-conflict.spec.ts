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
  return { token, planId };
}

test("TC-31: conflict flow adds, resolves, and removes classes", async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { token, planId } = await createPlanAndAddMismatchedSections(request);
  await signIn(page, token);
  await page.goto(`/planner?plan=${planId}`);

  await page.getByRole("button", { name: "Add MATH 221 section 01" }).click();
  await expect(page.getByText("Weekly schedule")).toBeVisible();

  await page.getByRole("button", { name: "Add PSY 101 section 01" }).click();
  const sheet = page.getByRole("dialog", { name: "Resolve a time conflict" });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByText(/overlap for 30 minutes on Tuesday and Thursday/)).toBeVisible();
  await sheet.getByRole("button", { name: "Add anyway" }).click();

  await expect(page.getByText("1 course conflict")).toBeVisible();
  await expect(page.getByText("Conflict", { exact: true }).first()).toBeVisible();

  const tuesday = page.getByRole("region", { name: "Tuesday, has a conflict" });
  await expect(tuesday).toContainText("Conflict");
  await expect(tuesday.locator('[data-testid="conflict-icon"]')).toBeVisible();

  await page.getByRole("button", { name: "Switch section to PSY 101 section 02" }).click();
  await expect(page.getByText("1 course conflict")).not.toBeVisible();
  await expect(page.getByText("Conflict", { exact: true })).not.toBeVisible();
  await expect(page.getByText("DRAFT PLAN", { exact: true }).first()).toBeVisible();

  await page
    .getByRole("button", { name: /^MATH 221 Calculus II.*Tuesday/ })
    .first()
    .click();
  await page.getByRole("button", { name: "Remove from plan" }).click();
  await expect(page.getByRole("button", { name: /^MATH 221 Calculus II.*Tuesday/ })).toHaveCount(0);
});
