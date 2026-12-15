import { expect, test } from "@playwright/test";

test("home page loads and shows UCPERT", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "UCPERT" })).toBeVisible();
});
