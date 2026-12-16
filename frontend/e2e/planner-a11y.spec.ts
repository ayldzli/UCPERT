import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { API_URL, createStudent, signIn } from "./helpers";

async function seriousViolations(page: import("@playwright/test").Page) {
  const results = await new AxeBuilder({ page }).analyze();
  return results.violations
    .filter((violation) => violation.impact === "serious" || violation.impact === "critical")
    .map(
      (violation) =>
        `${violation.id}: ${violation.nodes.map((node) => node.target.join(" ")).join(" | ")}`,
    );
}

test("/planner conflict and Resolve sheet have no serious axe violations", async ({
  page,
  request,
}) => {
  const { token } = await createStudent(request, { withCurriculum: true });
  const headers = { Authorization: `Bearer ${token}` };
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

  await signIn(page, token);
  await page.goto(`/planner?plan=${planId}`);
  await expect(page.getByText("Weekly schedule")).toBeVisible();
  expect(await seriousViolations(page)).toEqual([]);

  await page.getByRole("searchbox", { name: "Search courses" }).fill("PSY101");
  await page.getByRole("button", { name: "Add PSY 101 section 01" }).click();
  const dialog = page.getByRole("dialog", { name: "Resolve a time conflict" });
  await expect(dialog).toBeVisible();
  // Scan the settled sheet: its buttons are briefly disabled while the add is answered.
  await expect(dialog.getByRole("button", { name: "Add anyway" })).toBeEnabled();
  expect(await seriousViolations(page)).toEqual([]);

  await page.getByRole("button", { name: "Add anyway" }).click();
  const conflictBanner = page.getByRole("alert").filter({ hasText: "course conflict" });
  await expect(conflictBanner).toContainText("1 course conflict");
  expect(await seriousViolations(page)).toEqual([]);

  // Start from the top: after the sheet closes, browsers return focus to the button that opened it.
  await page.getByRole("link", { name: /UCPERT/ }).focus();
  let firstBlockFocused = false;
  for (let index = 0; index < 40; index += 1) {
    await page.keyboard.press("Tab");
    const activeName = await page.evaluate(() => {
      const active = document.activeElement as HTMLElement | null;
      return active?.getAttribute("aria-label") ?? active?.textContent?.trim() ?? "";
    });
    if (/^MATH 221 Calculus II/.test(activeName)) {
      firstBlockFocused = true;
      break;
    }
  }

  expect(firstBlockFocused, "Tab should reach the first course block").toBe(true);
  const firstBlock = page.getByRole("button", { name: /^MATH 221 Calculus II.*Tuesday/ }).first();
  await expect(firstBlock).toBeFocused();
  await page.keyboard.press("Enter");
  const details = page.getByRole("dialog", { name: /MATH 221/ });
  await expect(details).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(details).not.toBeVisible();
});
