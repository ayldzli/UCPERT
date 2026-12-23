import { expect, test } from "@playwright/test";
import { PASSWORD, TEMPLATE_JSON, appAlert, createStudent, signIn, uniqueEmail } from "./helpers";

test("register → upload curriculum → search the catalogue → log out", async ({ page }) => {
  // 1. Register a unique user and land on /upload
  await page.goto("/register");
  await page.getByLabel("Full name").fill("E2E Tester");
  await page.getByLabel("Email").fill(uniqueEmail());
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/upload$/);

  // 2. Upload the sample curriculum and see the success message
  await page.getByLabel(/Choose a curriculum file/).setInputFiles(TEMPLATE_JSON);
  await page.getByRole("button", { name: "Upload" }).click();
  await expect(
    page.getByText("Curriculum validated – 12 courses (Computer Engineering (B.Sc.))"),
  ).toBeVisible();
  await expect(page.getByText("Active curriculum")).toBeVisible();

  // 3. Courses → search "psych" → PSY 101
  await page.getByRole("link", { name: "Courses" }).click();
  await expect(page).toHaveURL(/\/courses$/);
  await expect(page.getByText("12 courses available")).toBeVisible();
  await page.getByLabel("Search name or course code").fill("psych");
  await expect(page.getByText("1 course available")).toBeVisible();
  await expect(page.getByText("PSY 101")).toBeVisible();
  await expect(page).toHaveURL(/\/courses\?q=psych$/);

  // 4. Log out; a protected page now redirects to /login
  await page.getByRole("button", { name: /E2E Tester/ }).click();
  await page.getByRole("menuitem", { name: "Log out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/courses");
  await expect(page).toHaveURL(/\/login$/);
});

test("after logging out, the login form is empty and a second login works", async ({
  page,
  request,
}) => {
  // Next.js keeps the visited /login page alive; it used to come back with the last user's email and password
  // and a button stuck on "Logging in…" (found in the final-demo rehearsal).
  const first = await createStudent(request);
  const second = await createStudent(request);
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(first.email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/planner/);

  await page.getByRole("button", { name: /E2E Tester/ }).click();
  await page.getByRole("menuitem", { name: "Log out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByLabel("Email", { exact: true })).toHaveValue("");
  await expect(page.getByLabel("Password")).toHaveValue("");

  await page.getByLabel("Email", { exact: true }).fill(second.email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/planner/);
});

test("a wrong password shows the server's message", async ({ page, request }) => {
  const { email } = await createStudent(request);
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("not-the-password");
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(appAlert(page)).toContainText("Incorrect email or password.");
  await expect(page).toHaveURL(/\/login$/);
});

test("registering the same email twice shows the 409 message", async ({ page, request }) => {
  const { email } = await createStudent(request);
  await page.goto("/register");
  await page.getByLabel("Full name").fill("Someone Else");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(appAlert(page)).toContainText("An account with this email already exists.");
});

test("an invalid email and a short password show two field messages", async ({ page }) => {
  await page.goto("/register");
  await page.getByLabel("Full name").fill("E2E Tester");
  await page.getByLabel("Email").fill("not-an-email");
  await page.getByLabel("Password").fill("123");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Enter a valid email address.")).toBeVisible();
  await expect(page.getByText("Password must be at least 8 characters.")).toBeVisible();
});

test("a broken curriculum lists every problem and keeps the old one active", async ({
  page,
  request,
}) => {
  const { token } = await createStudent(request, { withCurriculum: true });
  await signIn(page, token);
  await page.goto("/upload");
  await expect(page.getByText("12", { exact: true })).toBeVisible(); // active course count

  const broken = {
    program: "Broken",
    courses: [{ code: "X1", title: "", credits: 3, sections: [] }],
  };
  await page.getByLabel(/Choose a curriculum file/).setInputFiles({
    name: "broken.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(broken)),
  });
  await page.getByRole("button", { name: "Upload" }).click();
  const alert = appAlert(page);
  await expect(alert).toContainText("The curriculum is missing required data.");
  await expect(alert).toContainText("courses[0].title");
  await expect(page.getByText("12", { exact: true })).toBeVisible(); // still the old curriculum
});

test("a .txt file is rejected right away", async ({ page, request }) => {
  const { token } = await createStudent(request);
  await signIn(page, token);
  await page.goto("/upload");
  await page.getByLabel(/Choose a curriculum file/).setInputFiles({
    name: "plan.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("hello"),
  });
  await expect(appAlert(page)).toContainText("Unsupported file type");
  await expect(page.getByRole("button", { name: "Upload" })).toBeDisabled();
});

test("without a curriculum the catalogue points to the upload page", async ({ page, request }) => {
  const { token } = await createStudent(request);
  await signIn(page, token);
  await page.goto("/courses");
  await expect(page.getByText("No curriculum uploaded yet")).toBeVisible();
  await page.getByRole("link", { name: "Upload curriculum" }).click();
  await expect(page).toHaveURL(/\/upload$/);
});

test("an expired token does not block the public register page", async ({ page }) => {
  await signIn(page, "expired-token");
  await page.goto("/register");
  await expect(page).toHaveURL(/\/register$/);
  await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
});
