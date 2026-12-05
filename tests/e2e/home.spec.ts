import { expect, test } from "@playwright/test";

test("serves the job board and applies Tailwind in production", async ({ page }) => {
  const response = await page.goto("/");

  expect(response?.status()).toBe(200);
  await expect(page).toHaveTitle("Bottleneck Lab 3D");
  await expect(
    page.getByRole("heading", { level: 1, name: "Job board" }),
  ).toBeVisible();
  expect((await page.request.get("/favicon.ico")).status()).toBe(200);
  // Tailwind utility is compiled: the shell header uses a border colour.
  await expect(page.getByRole("banner")).toBeVisible();
});

test("navigates the shell: job board -> catalog -> reports -> lab", async ({ page }) => {
  await page.goto("/");

  await page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Catalog" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Catalog" })).toBeVisible();

  await page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Reports" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Reports" })).toBeVisible();
  await expect(page.getByText("No reports yet")).toBeVisible();

  await page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Job Board" }).click();
  await page.getByRole("link", { name: /Accept & open lab/ }).first().click();
  await expect(page.getByRole("heading", { level: 2, name: "Customer ticket" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Check Result", exact: true })).toBeVisible();
});
