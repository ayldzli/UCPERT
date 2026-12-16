import { test } from "@playwright/test";
import { createConflictPlan, createStudent, signIn } from "./helpers";

// TEMPORARY diagnostics for the Firefox/WebKit failures – removed before merge.
const logs: string[] = [];
function watch(page: import("@playwright/test").Page) {
  page.on("console", (m) => {
    if (m.type() === "error" || m.type() === "warning") logs.push(`console.${m.type()}: ${m.text().slice(0, 3000)}`);
  });
  page.on("pageerror", (e) => logs.push(`pageerror: ${e.message.slice(0, 3000)}`));
}

test("DIAG register form", async ({ page }, info) => {
  watch(page);
  await page.goto("/register");
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1500);
  await page.getByLabel("Full name").fill("Diag Tester");
  await page.getByLabel("Email").fill("diag@std.yildiz.edu.tr");
  await page.getByLabel("Password").fill("Secret123!");
  const state = await page.evaluate(() => ({
    inputs: [...document.querySelectorAll("input")].map((i) => `${i.name || i.id}=${i.value}`),
    disabled: (document.querySelector("form button[type=submit]") as HTMLButtonElement | null)?.disabled,
  }));
  console.log(`DIAG[${info.project.name}] register state ${JSON.stringify(state)}`);
  console.log(`DIAG[${info.project.name}] logs:\n${logs.join("\n---\n")}`);
});

test("DIAG overflow", async ({ page, request }, info) => {
  const { token } = await createStudent(request, { withCurriculum: true });
  const planId = await createConflictPlan(request, token);
  await signIn(page, token);
  for (const path of ["/upload", "/courses", `/planner?plan=${planId}`]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1000);
    const wide = await page.evaluate(() => {
      const w = window.innerWidth;
      return [...document.querySelectorAll("body *")]
        .map((el) => ({ el, r: el.getBoundingClientRect() }))
        .filter(({ r }) => r.right > w + 0.5 && r.width > 0)
        .slice(0, 12)
        .map(({ el, r }) => `${el.tagName.toLowerCase()}.${String((el as HTMLElement).className).slice(0, 90)} right=${r.right.toFixed(1)} width=${r.width.toFixed(1)} text="${(el.textContent || "").trim().slice(0, 40)}"`);
    });
    const sizes = await page.evaluate(() => `scrollWidth=${document.documentElement.scrollWidth} innerWidth=${window.innerWidth}`);
    console.log(`DIAG[${info.project.name}] ${path} ${sizes}\n  ${wide.join("\n  ")}`);
  }
});

test("DIAG tab order", async ({ page, request }, info) => {
  const { token } = await createStudent(request, { withCurriculum: true });
  const planId = await createConflictPlan(request, token);
  await signIn(page, token);
  await page.goto(`/planner?plan=${planId}`);
  await page.waitForLoadState("networkidle");
  const seen: string[] = [];
  for (let i = 0; i < 60; i += 1) {
    await page.keyboard.press("Tab");
    seen.push(
      await page.evaluate(() => {
        const a = document.activeElement as HTMLElement | null;
        return `${a?.tagName.toLowerCase()} "${(a?.getAttribute("aria-label") ?? a?.textContent ?? "").trim().slice(0, 40)}"`;
      }),
    );
  }
  console.log(`DIAG[${info.project.name}] tab order:\n  ${seen.join("\n  ")}`);
});
