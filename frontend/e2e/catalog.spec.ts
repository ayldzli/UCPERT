import { expect, test } from "@playwright/test";
import { API_URL, createStudent, signIn } from "./helpers";

/**
 * Beyond the SRS: choose a shared department curriculum instead of uploading a file, then type in completed courses.
 * Needs the shipped curricula in the database: `cd backend && uv run python scripts/load_catalogs.py` (CI does this).
 */
test("a new student chooses a department curriculum and adds completed courses", async ({
  page,
  request,
}) => {
  const { token } = await createStudent(request);
  const catalogs = await request.get(`${API_URL}/catalogs`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const sample = ((await catalogs.json()) as { university: string }[]).some(
    (c) => c.university === "UCPERT Sample University",
  );
  test.skip(!sample, "Run backend/scripts/load_catalogs.py first – no shared curricula loaded.");

  await signIn(page, token);
  await page.goto("/upload");
  await expect(page.getByRole("heading", { name: "Choose your department" })).toBeVisible();
  await page.getByLabel("University").selectOption("UCPERT Sample University");
  await expect(page.getByText(/12 courses/)).toBeVisible();
  await page.getByRole("button", { name: "Use this curriculum" }).click();
  await expect(page.getByText(/is now your curriculum/)).toBeVisible();

  // the active curriculum says where it came from
  await expect(page.getByRole("term").filter({ hasText: /^Department$/ })).toBeVisible();
  await expect(page.getByText(/Made-up sample curriculum/).last()).toBeVisible();

  // completed courses: typed in, saved, titles from the chosen curriculum
  await page.getByLabel("Course code").fill("cs 101");
  await page.getByLabel("Grade", { exact: true }).selectOption("BB");
  await page.getByRole("button", { name: "Add" }).click();
  await page.getByRole("button", { name: "Save completed courses" }).click();
  await expect(page.getByText("Completed courses saved")).toBeVisible();
  await expect(page.getByText("Introduction to Programming")).toBeVisible();

  // the copy works like an upload
  await page.goto("/courses");
  await expect(page.getByText("12 courses available")).toBeVisible();
});
