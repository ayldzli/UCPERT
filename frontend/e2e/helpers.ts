import path from "node:path";
import fs from "node:fs";
import type { APIRequestContext, Page } from "@playwright/test";

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";
export const PASSWORD = "Secret123!";
/** The sample curriculum (12 courses); MATH221 and PSY101-01 clash on Tue/Thu. */
export const TEMPLATE_JSON = path.resolve(__dirname, "../../docs/curriculum_template.json");

let counter = 0;
export function uniqueEmail(prefix = "e2e"): string {
  counter += 1;
  return `${prefix}+${Date.now()}${counter}${Math.floor(Math.random() * 1000)}@std.yildiz.edu.tr`;
}

/** Creates a fake student through the API, optionally with the sample curriculum, and returns a token. */
export async function createStudent(
  request: APIRequestContext,
  options: { withCurriculum?: boolean } = {},
): Promise<{ email: string; token: string }> {
  const email = uniqueEmail();
  const registered = await request.post(`${API_URL}/auth/register`, {
    data: { email, password: PASSWORD, full_name: "E2E Tester" },
  });
  if (!registered.ok()) throw new Error(`register failed: ${registered.status()}`);
  const login = await request.post(`${API_URL}/auth/login`, {
    data: { email, password: PASSWORD },
  });
  const { access_token: token } = (await login.json()) as { access_token: string };

  if (options.withCurriculum) {
    const upload = await request.post(`${API_URL}/curriculum/upload`, {
      headers: { Authorization: `Bearer ${token}` },
      multipart: {
        file: {
          name: "curriculum_template.json",
          mimeType: "application/json",
          buffer: fs.readFileSync(TEMPLATE_JSON),
        },
      },
    });
    if (!upload.ok()) throw new Error(`upload failed: ${upload.status()}`);
  }
  return { email, token };
}

/** Starts the page already logged in (the app reads the token from localStorage). */
export async function signIn(page: Page, token: string): Promise<void> {
  await page.addInitScript((t) => window.localStorage.setItem("ucpert_token", t), token);
}

/** The page's own error/success alert (Next.js adds a second, empty role="alert" route announcer). */
export function appAlert(page: Page) {
  return page.locator('[role="alert"]:not(#__next-route-announcer__)');
}

/** Gives the student a plan with the MATH221 / PSY101-01 clash (added with force) and returns its id. */
export async function createConflictPlan(
  request: APIRequestContext,
  token: string,
): Promise<number> {
  const headers = { Authorization: `Bearer ${token}` };
  const plan = await request.post(`${API_URL}/plans`, { headers, data: { semester: "Fall 2026" } });
  const { id } = (await plan.json()) as { id: number };
  for (const [code, force] of [
    ["MATH221", false],
    ["PSY101", true],
  ] as const) {
    const found = await request.get(`${API_URL}/courses?q=${code}`, { headers });
    const { items } = (await found.json()) as {
      items: { code: string; sections: { id: number; section: string }[] }[];
    };
    const section = items.find((c) => c.code === code)!.sections.find((s) => s.section === "01")!;
    const added = await request.post(`${API_URL}/plans/${id}/sections`, {
      headers,
      data: { section_id: section.id, force },
    });
    if (!added.ok()) throw new Error(`adding ${code} failed: ${added.status()}`);
  }
  return id;
}

/** Code the backend accepts for advisor sign-up in the e2e run (ADVISOR_REGISTRATION_CODE, set in CI). */
export const ADVISOR_CODE = process.env.E2E_ADVISOR_CODE ?? "e2e-advisor-code";

/** Registers and logs in a fresh advisor; returns null when the backend has no matching advisor code. */
export async function createAdvisor(
  request: APIRequestContext,
): Promise<{ email: string; token: string } | null> {
  const email = uniqueEmail("advisor").replace("@std.", "@");
  const registered = await request.post(`${API_URL}/auth/register`, {
    data: {
      email,
      password: PASSWORD,
      full_name: "Dr. E2E Advisor",
      role: "advisor",
      advisor_code: ADVISOR_CODE,
    },
  });
  if (!registered.ok()) return null;
  const login = await request.post(`${API_URL}/auth/login`, {
    data: { email, password: PASSWORD },
  });
  const { access_token } = (await login.json()) as { access_token: string };
  return { email, token: access_token };
}
