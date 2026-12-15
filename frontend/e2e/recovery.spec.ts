import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { createStudent, signIn } from "./helpers";

/**
 * Beyond the SRS: forgot password and email verification, using the real emails the backend writes into its
 * outbox folder (MAIL_BACKEND=outbox, the default). Skipped when the folder is not next to this repo's frontend.
 */
const OUTBOX = path.resolve(__dirname, process.env.E2E_OUTBOX_DIR ?? "../../backend/outbox");

/** The newest email to `to` whose subject contains `subject`, waiting up to 5 s for it to appear. */
async function newestEmail(to: string, subject: string): Promise<string> {
  for (let i = 0; i < 50; i++) {
    if (fs.existsSync(OUTBOX)) {
      const files = fs
        .readdirSync(OUTBOX)
        .filter((f) => f.endsWith(".eml"))
        .sort()
        .reverse();
      for (const f of files) {
        const text = fs.readFileSync(path.join(OUTBOX, f), "utf8");
        if (text.includes(`To: ${to}`) && text.includes(subject)) return text;
      }
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`no "${subject}" email to ${to} in ${OUTBOX}`);
}

/** Undo quoted-printable encoding (soft line breaks and =XX bytes) – enough for the ASCII link. */
function decodeQuotedPrintable(text: string): string {
  return text
    .replace(/=\r?\n/g, "")
    .replace(/=([0-9A-F]{2})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));
}

function link(email: string, page: string): string {
  const m = decodeQuotedPrintable(email).match(
    new RegExp(`https?://\\S+/${page}\\?token=[A-Za-z0-9_-]+`),
  );
  if (!m) throw new Error(`no ${page} link in the email`);
  return new URL(m[0]).pathname + new URL(m[0]).search; // same server as the test, whatever FRONTEND_URL says
}

test.skip(!fs.existsSync(path.dirname(OUTBOX)), "backend folder not found next to the frontend");

test("forgot password: the emailed link sets a new password", async ({ page, request }) => {
  const { email } = await createStudent(request);
  await page.goto("/login");
  await page.getByRole("link", { name: "Forgot password?" }).click();
  await expect(page.getByRole("heading", { name: "Forgot your password?" })).toBeVisible();
  // the first visit compiles the page in `next dev`; retype until the form keeps the value
  await expect(async () => {
    await page.getByRole("textbox", { name: "Email" }).fill(email);
    await expect(page.getByRole("button", { name: "Send reset link" })).toBeEnabled({
      timeout: 500,
    });
  }).toPass();
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByText("Check your email")).toBeVisible();

  await page.goto(link(await newestEmail(email, "Reset your UCPERT password"), "reset-password"));
  await page.getByLabel("New password", { exact: true }).fill("Fresh-Start-2027");
  await page.getByLabel("New password again").fill("Fresh-Start-2027");
  await page.getByRole("button", { name: "Set new password" }).click();
  await expect(page.getByText("Password changed")).toBeVisible();

  await page.getByRole("main").getByRole("link", { name: "Log in" }).click();
  await page.getByRole("textbox", { name: "Email" }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill("Fresh-Start-2027");
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).not.toHaveURL(/\/login$/);
});

test("the verification email confirms the address and the reminder goes away", async ({
  page,
  request,
}) => {
  const { email, token } = await createStudent(request);
  await signIn(page, token);
  await page.goto("/upload");
  await expect(page.getByRole("region", { name: "Email confirmation" })).toBeVisible();

  await page.goto(
    link(await newestEmail(email, "Confirm your UCPERT email address"), "verify-email"),
  );
  await expect(page.getByText("Email address confirmed")).toBeVisible();
  await page.goto("/upload");
  await expect(page.getByRole("heading", { name: "Upload your curriculum" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Email confirmation" })).toHaveCount(0);
});
