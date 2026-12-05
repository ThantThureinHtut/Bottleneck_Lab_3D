import { expect, test, type Page } from "@playwright/test";

function browserErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  page.on("response", (response) => { if (response.status() === 404) errors.push(`404 ${response.url()}`); });
  return errors;
}

const bench = (page: Page) => page.getByRole("region", { name: "PC workbench", exact: true });
const check = (page: Page) => page.getByRole("button", { name: "Check Result", exact: true });
const notices = (page: Page) => page.getByLabel("Notifications", { exact: true });

async function expectOfflineReply(page: Page, button: string, purpose: "customer" | "feedback") {
  const [response] = await Promise.all([
    page.waitForResponse((response) => new URL(response.url()).pathname === "/api/coach"
      && response.request().method() === "POST"),
    page.getByRole("button", { name: button, exact: true }).click(),
  ]);
  expect(response.status()).toBe(200);
  expect(await response.json()).toMatchObject({ purpose, source: "local", reason: "offline" });
  await expect(page.getByText("Offline · scripted reply", { exact: true })).toBeVisible();
}

async function install(page: Page, part: string, slot: string) {
  const workbench = bench(page);
  const choice = workbench.getByRole("button", { name: part, exact: true });
  if (await choice.getAttribute("aria-expanded") !== "true") await choice.press("Enter");
  await workbench.getByLabel("Target slot").selectOption({ label: slot });
  await workbench.getByRole("button", { name: "Install", exact: true }).press("Enter");
}

async function diagnose(page: Page, tool: string) {
  await page.getByRole("button", { name: tool, exact: true }).click();
}

test("keyboard builds and delivers, rejects an invalid socket, and reports over budget", async ({ page }) => {
  const errors = browserErrors(page);
  await page.goto("/lab/mission-build-esports");
  await expect(bench(page).getByLabel("Target slot")).toHaveValue("bench@bench");
  await install(page, "Fractal Design Meshify 2 Compact Black Solid", "Case bench");
  await expect(notices(page)).toContainText("Part installed.");
  await expect(bench(page).getByLabel("Target slot")).toHaveCount(0);
  await install(page, "ASRock B550 Phantom Gaming 4", "Motherboard tray");
  await bench(page).getByRole("button", { name: "AMD Ryzen 5 7600", exact: true }).press("Enter");
  await expect(bench(page).getByRole("button", { name: "Install", exact: true })).toBeDisabled();
  await expect(bench(page).getByText("The CPU socket does not match.")).toBeVisible();
  for (const [part, slot] of [
    ["AMD Ryzen 5 5600X", "CPU socket (AM4)"],
    ["be quiet! Pure Rock 2 FX", "Cooler mount (AM4)"],
    ["Corsair Vengeance LPX 16GB (2x8GB) DDR4-3200", "Memory slot A1 (AM4)"],
    ["WD Blue SN580 1TB NVMe SSD", "M.2 storage slot (AM4)"],
    ["Corsair RM650e (2025) 650W 80+ Gold", "Power supply bay"],
    ["MSI GeForce RTX 4060 VENTUS 2X BLACK 8G OC", "Graphics card slot (AM4)"],
  ]) await install(page, part, slot);
  const installed = page.getByRole("list", { name: "Installed parts", exact: true });
  const unplugged = installed.getByRole("button", { name: "Connect", exact: true });
  await expect(unplugged).toHaveCount(3);
  for (let cable = 0; cable < 3; cable++) await unplugged.first().click();
  await expect(unplugged).toHaveCount(0);
  await check(page).click();
  await expect(page.getByText("Not deliverable", { exact: true })).toBeVisible();
  await expect(notices(page)).toContainText("Check failed");
  await expect(page.getByText(/quote exceeds the customer.s budget/i)).toBeVisible();
  const expensiveGpu = installed.getByRole("listitem").filter({ hasText: "MSI GeForce RTX 4060" });
  await expensiveGpu.getByRole("button", { name: "Detach" }).click();
  await expect(expensiveGpu).toHaveCount(0);
  await expect(notices(page)).toContainText("Part removed.");
  await expect(page.getByText("PC changed · Check again")).toBeVisible();
  await install(page, "Sapphire Pulse Radeon RX 6600 8GB", "Graphics card slot (AM4)");
  await installed.getByRole("listitem").filter({ hasText: "Sapphire Pulse Radeon RX 6600" }).getByRole("button", { name: "Connect", exact: true }).click();
  await check(page).click();
  await expect(page.getByText("Ready to deliver", { exact: true })).toBeVisible();
  await expect(notices(page)).toContainText("Check passed");
  await page.getByRole("button", { name: "Hand over" }).click();
  await page.getByRole("link", { name: "Open handover report" }).click();
  await expect(page.getByRole("region", { name: "Service report" })).toContainText("3,412.00");
  expect(errors).toEqual([]);
});

test("repairs the two seeded faults and resets the lab ten times", async ({ page }) => {
  const errors = browserErrors(page);
  await page.goto("/lab/mission-repair-no-display");
  const workbench = bench(page);
  await expect(workbench.getByText("Loading part models…")).toHaveCount(0);
  await workbench.getByText("Inspect a component", { exact: true }).click();
  await workbench.getByRole("button", { name: /Graphics card ·/ }).click();
  await expect(workbench.locator("[data-workbench-viewport]")).toContainText("MSI GeForce RTX 4060");
  await workbench.getByRole("button", { name: /Power supply ·/ }).click();
  await expect(workbench.locator("[data-workbench-viewport]")).toContainText("Corsair RM650e");
  await workbench.getByRole("button", { name: "Reset view", exact: true }).click();
  await workbench.getByRole("button", { name: "Expand view", exact: true }).click();
  await expect(workbench.getByRole("button", { name: "Close expanded view", exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(workbench.getByRole("button", { name: "Expand view", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Power on", exact: true }).click();
  await diagnose(page, "Run POST");
  await expect(page.getByRole("list", { name: "Startup stages" }).getByText("Stopped")).toHaveCount(1);
  await expect(page.getByRole("list", { name: "Diagnostic evidence log" })).toContainText("POST stopped at the DRAM");
  await expect(page.getByRole("button", { name: "Reseat" })).toBeDisabled();
  await page.getByRole("button", { name: "Power off", exact: true }).click();
  await page.getByRole("button", { name: "Reseat" }).click();
  await expect(workbench.locator("[data-workbench-viewport]")).toHaveAttribute("data-part-motion", "reseat");
  await page.getByRole("button", { name: "Power on", exact: true }).click();
  await diagnose(page, "Run POST");
  await expect(page.getByRole("list", { name: "Diagnostic evidence log" })).toContainText("POST stopped at the VGA");
  await page.getByRole("button", { name: "Power off", exact: true }).click();
  await page.getByRole("list", { name: "Cables for gpu-1" }).getByRole("button", { name: "Reconnect" }).click();
  await page.getByRole("button", { name: "Power on", exact: true }).click();
  await diagnose(page, "Run POST");
  await page.getByText("More tests", { exact: true }).click();
  await diagnose(page, "Run memory test");
  await diagnose(page, "Run power check");
  await page.getByRole("checkbox", { name: "Loose / unseated memory" }).check();
  await page.getByRole("checkbox", { name: "Disconnected GPU power" }).check();
  await page.getByRole("button", { name: "Submit diagnosis" }).click();
  await check(page).click();
  await expect(page.getByText("Ready to deliver", { exact: true })).toBeVisible();
  await expect(notices(page)).toContainText("Check passed");
  await page.getByRole("button", { name: "Hand over" }).click();
  const canvas = bench(page).locator("canvas");
  const originalCanvas = await canvas.elementHandle();
  for (let index = 0; index < 10; index++) {
    await page.getByRole("button", { name: "Reset job" }).click();
    await expect(bench(page)).toHaveCount(1);
    await expect(canvas).toHaveCount(1);
    expect(await originalCanvas.evaluate((element) => element.isConnected)).toBe(true);
    await expect(bench(page).getByRole("button", { name: "Zoom in" })).toBeEnabled();
  }
  await expect(page.getByText("No result yet")).toBeVisible();
  await expect(page.getByRole("button", { name: "Power on", exact: true })).toBeEnabled();
  await expect(page.getByLabel("Experience: 100 XP")).toBeVisible();
  expect(errors).toEqual([]);
});

test("upgrades graphics memory and uses offline customer and mentor replies", async ({ page }) => {
  const errors = browserErrors(page);
  await page.goto("/lab/mission-upgrade-1440p");
  await expect(bench(page).getByRole("button", { name: "Zoom in" })).toBeEnabled();
  await expect(bench(page).getByText("Loading part models…")).toHaveCount(0);
  await check(page).click();
  await expect(page.getByText("Not deliverable", { exact: true })).toBeVisible();
  const parts = page.getByRole("list", { name: "Current parts" });
  await parts.getByRole("listitem").filter({ hasText: "RTX 4060" }).getByRole("button", { name: "Remove to replace" }).click();
  await expect(bench(page).locator("[data-workbench-viewport]")).toHaveAttribute("data-part-motion", "detach");
  await install(page, "MSI GeForce RTX 3060 VENTUS 2X 12G OC", "Graphics card slot (AM5)");
  await expect(bench(page).locator("[data-workbench-viewport]")).toHaveAttribute("data-part-motion", "attach");
  await parts.getByRole("button", { name: "Connect pcie-8" }).click();
  await check(page).click();
  await expect(page.getByText("Ready to deliver", { exact: true })).toBeVisible();
  await expect(page.getByText("+21 pts", { exact: true })).toBeVisible();
  await page.getByText("Customer and coach", { exact: true }).click();
  await page.getByLabel("Question for the customer").fill("What is your budget?");
  await expectOfflineReply(page, "Ask customer", "customer");
  await expect(page.getByText("My budget is RM 1500.00.")).toBeVisible();
  await expectOfflineReply(page, "Explain Check result", "feedback");
  await expect(page.getByText("Review the submitted simulator check for the findings, quote, and workload target.")).toBeVisible();
  await page.getByRole("button", { name: "Hand over" }).click();
  await page.getByRole("link", { name: "Open handover report" }).click();
  await expect(page.getByRole("heading", { name: "Job delivered" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("touch can install, remove, and undo without a drag", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  try {
    const page = await context.newPage();
    const errors = browserErrors(page);
    await page.goto("/lab/mission-build-esports");
    const canvas = bench(page).locator("canvas");
    await expect(bench(page).getByRole("button", { name: "Reset view" })).toBeEnabled();
    await canvas.scrollIntoViewIfNeeded();
    const beforeScroll = await page.evaluate(() => window.scrollY);
    const { x, y, width, height } = (await canvas.boundingBox())!;
    const finger = { x: x + width / 2, y: y + height / 2 };
    const touch = await context.newCDPSession(page);
    await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [finger] });
    for (const offset of [30, 65, 100]) {
      await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ ...finger, y: finger.y - offset }] });
    }
    await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(beforeScroll);

    const search = bench(page).getByRole("searchbox", { name: "Search parts" });
    await search.fill("meshify");
    await expect(bench(page).getByRole("button", { name: "AMD Ryzen 5 7600", exact: true })).toHaveCount(0);
    const part = bench(page).getByRole("button", { name: "Fractal Design Meshify 2 Compact Black Solid", exact: true });
    if (await part.getAttribute("aria-expanded") !== "true") await part.tap();
    await expect(bench(page).getByLabel("Target slot")).toHaveValue("bench@bench");
    await bench(page).getByRole("button", { name: "Install", exact: true }).tap();
    await expect(notices(page)).toContainText("Part installed.");
    const installed = page.getByRole("list", { name: "Installed parts", exact: true });
    await installed.getByRole("button", { name: "Detach" }).tap();
    await expect(installed).toHaveCount(0);
    await bench(page).getByRole("button", { name: "Undo", exact: true }).tap();
    await expect(notices(page)).toContainText("Last change undone.");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
    await page.reload();
    await expect(page.getByRole("list", { name: "Installed parts", exact: true })).toContainText("Fractal Design Meshify 2 Compact");
    expect(errors).toEqual([]);
  } finally {
    await context.close();
  }
});
