import { readFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { PerspectiveCamera, Vector3 } from "three";
import { triangleGlb } from "./triangle-glb";

const fixture = "/";
test.use({ viewport: { width: 1280, height: 1000 } });
const stage = "[data-workbench-viewport] canvas";
const count = (page: Page) => page.getByLabel("Committed part count");
const caseButton = (page: Page) => page.getByRole("button", { name: "Synthetic case" });

test.beforeEach(async ({ page }) => {
  const out = process.env.T05_FIXTURE_BUILD_DIR!;
  await page.route("https://workbench.test/**", async (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === "/") {
      await route.fulfill({ contentType: "text/html", body: await readFile(join(out, "index.html")) });
    } else if (pathname.startsWith("/assets/")) {
      await route.fulfill({ path: join(out, "assets", basename(pathname)) });
    } else {
      await route.fulfill({ status: 404 });
    }
  });
});

async function dragToBench(page: Page, part: string, snapOffset = 0) {
  await expect(page.getByRole("button", { name: "Zoom in" })).toBeEnabled();
  const source = await page.getByRole("button", { name: part, exact: true }).boundingBox();
  const canvas = await page.locator(stage).boundingBox();
  if (!source || !canvas) throw new Error("Missing inventory or canvas bounds");
  const camera = new PerspectiveCamera(35, canvas.width / canvas.height, 0.01, 10);
  camera.position.set(0.82, 0.62, 1.1);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const target = new Vector3(0, 0.025, 0).project(camera);
  await page.mouse.move(source.x + source.width / 2, source.y + source.height / 2);
  await page.mouse.down();
  await page.mouse.move(canvas.x + (target.x + 1) * canvas.width / 2 + snapOffset,
    canvas.y + (1 - target.y) * canvas.height / 2, { steps: 12 });
}

async function keyboardInstall(page: Page, part: string, slot: string) {
  await page.getByRole("button", { name: part, exact: true }).press("Enter");
  await page.getByLabel("Target slot").selectOption({ label: slot });
  await page.getByRole("button", { name: "Install", exact: true }).press("Enter");
}

test("mouse uses one canvas, pointer capture and slot raycasts, with click sound only after commit", async ({ page }) => {
  await page.addInitScript(() => {
    const original = AudioContext.prototype.createOscillator;
    AudioContext.prototype.createOscillator = function () {
      const clicks = Number(document.body.dataset.clicks ?? "0");
      document.body.dataset.clicks = String(clicks + 1);
      return original.call(this);
    };
    document.addEventListener("gotpointercapture", () => { document.body.dataset.captured = "yes"; });
  });
  await page.goto(fixture);
  await expect(page.locator(stage)).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Zoom in" })).toBeEnabled();
  await dragToBench(page, "Synthetic cpu");
  await expect(page.locator("body")).toHaveAttribute("data-captured", "yes");
  await page.mouse.up();
  await expect(page.getByText("This part does not fit that slot.")).toBeVisible();
  await expect(count(page)).toHaveText("0");

  await dragToBench(page, "Synthetic case");
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect(page.getByText("Drag canceled.")).toBeVisible();
  await expect(count(page)).toHaveText("0");
  await expect(page.locator("body")).not.toHaveAttribute("data-clicks", /.+/);

  await dragToBench(page, "Synthetic case", 24);
  await expect(count(page)).toHaveText("0");
  await page.mouse.up();
  await expect(count(page)).toHaveText("1");
  await expect(page.locator("body")).toHaveAttribute("data-clicks", "1");

  await dragToBench(page, "Synthetic case");
  await page.mouse.up();
  await expect(page.getByText("That slot is occupied.")).toBeVisible();
  await expect(count(page)).toHaveText("1");
  await expect(page.locator("body")).toHaveAttribute("data-clicks", "1");
});

test("keyboard builds the full fixture, then removes and undoes repeated edits", async ({ page }) => {
  await page.goto(fixture);
  await page.getByRole("button", { name: "Mute click", exact: true }).click();
  await expect(page.getByRole("button", { name: "Unmute click", exact: true })).toHaveAttribute("aria-pressed", "true");
  await caseButton(page).press("Space");
  await expect(page.getByLabel("Target slot")).toHaveValue("/bench");
  await page.getByRole("button", { name: "Install", exact: true }).press("Enter");
  await expect(count(page)).toHaveText("1");

  for (const [part, slot] of [
    ["motherboard", "Motherboard tray"], ["psu", "Power supply bay"], ["cpu", "CPU socket"],
    ["ram", "Memory slot A1"], ["storage", "M.2 storage slot"], ["cooler", "Cooler mount"],
  ]) await keyboardInstall(page, `Synthetic ${part}`, slot);
  await expect(count(page)).toHaveText("7");

  const installed = page.getByLabel("Installed part");
  const remove = page.getByRole("button", { name: "Remove", exact: true });
  const undo = page.getByRole("button", { name: "Undo" });
  await installed.selectOption({ label: "Synthetic case · Case bench" });
  await expect(remove).toBeDisabled();
  for (let index = 0; index < 3; index++) {
    await installed.selectOption({ label: "Synthetic ram · Memory slot A1" });
    await remove.press("Enter");
    await expect(count(page)).toHaveText("6");
    await undo.press("Enter");
    await expect(count(page)).toHaveText("7");
  }
  await expect(page.getByText("Last change undone.")).toBeVisible();
});

test("cancels stale drags and blocks edits when the repair is powered", async ({ page }) => {
  await page.goto(fixture);
  await expect(page.locator(stage)).toBeVisible();
  await dragToBench(page, "Synthetic case");
  await page.getByRole("button", { name: "Fixture edit" }).evaluate((button) => (button as HTMLButtonElement).click());
  await page.mouse.up();
  await expect(page.getByText("The workbench changed. Try the edit again.")).toBeVisible();
  await expect(count(page)).toHaveText("0");

  await dragToBench(page, "Synthetic case");
  await page.getByRole("button", { name: "Fixture power" }).evaluate((button) => (button as HTMLButtonElement).click());
  await page.mouse.up();
  await expect(caseButton(page)).toBeDisabled();
  await expect(page.getByRole("button", { name: "Install", exact: true })).toBeDisabled();
  await expect(count(page)).toHaveText("0");
  await expect(page.getByLabel("Current revision")).toHaveText("2");
});

test("orbits and zooms, then keeps keyboard controls usable after WebGL context loss", async ({ page }) => {
  await page.goto(fixture);
  const canvas = page.locator(stage);
  await expect(canvas).toBeVisible();
  const before = await canvas.screenshot();
  await page.getByRole("button", { name: "Zoom in" }).click();
  await expect.poll(async () => (await canvas.screenshot()).equals(before)).toBe(false);
  const zoomed = await canvas.screenshot();
  const box = (await canvas.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 80, box.y + box.height / 2 + 30, { steps: 5 });
  await page.mouse.up();
  await expect.poll(async () => (await canvas.screenshot()).equals(zoomed)).toBe(false);
  await page.getByRole("button", { name: "Reset view" }).click();
  await expect.poll(async () => (await canvas.screenshot()).equals(before)).toBe(true);

  const lost = await canvas.evaluate((node: HTMLCanvasElement) => {
    const extension = node.getContext("webgl2")?.getExtension("WEBGL_lose_context");
    extension?.loseContext();
    return Boolean(extension);
  });
  expect(lost).toBe(true);
  await expect(page.getByText("3D view lost. Use the workbench controls below.")).toBeVisible();
  await keyboardInstall(page, "Synthetic case", "Case bench");
  await expect(count(page)).toHaveText("1");
});

test("a missing GLB shows the appropriate fallback and leaves editing usable", async ({ page }) => {
  let requests = 0;
  await page.route("**/models/case-atx.v1.glb", (route) => {
    requests++;
    return route.fulfill({ status: 404, body: "missing" });
  });
  await page.goto(`${fixture}?assets=missing`);
  await expect(page.locator(stage)).toBeVisible();
  expect(requests).toBe(0);
  await keyboardInstall(page, "Synthetic case", "Case bench");
  const fallback = process.env.T05_BROWSER_PRODUCTION === "1"
    ? "Some 3D models are unavailable. Use the workbench controls below."
    : "Some parts use development placeholders.";
  await expect(page.getByText(fallback)).toBeVisible();
  expect(requests).toBe(1);
  await expect(count(page)).toHaveText("1");
  await page.getByLabel("Installed part").selectOption({ label: "Synthetic case · Case bench" });
  await page.getByRole("button", { name: "Remove" }).press("Enter");
  await page.getByRole("button", { name: "Undo" }).press("Enter");
  await expect(count(page)).toHaveText("1");
  expect(requests).toBe(1);
});

test("loads a valid manifest GLB on first use and reuses it after remove and undo", async ({ page }) => {
  let requests = 0;
  await page.route("**/models/case-atx.v1.glb", (route) => {
    requests++;
    return route.fulfill({ contentType: "model/gltf-binary", body: triangleGlb() });
  });
  await page.goto(`${fixture}?assets=ready`);
  const canvas = page.locator(stage);
  await expect(canvas).toBeVisible();
  const emptyView = await canvas.screenshot();
  expect(requests).toBe(0);
  await keyboardInstall(page, "Synthetic case", "Case bench");
  await expect.poll(() => requests).toBe(1);
  await expect(page.getByText("Loading part models…")).toHaveCount(0);
  await expect(page.getByText(/3D models are unavailable|development placeholders/)).toHaveCount(0);
  await expect.poll(async () => (await canvas.screenshot()).equals(emptyView)).toBe(false);
  await page.getByLabel("Installed part").selectOption({ label: "Synthetic case · Case bench" });
  await page.getByRole("button", { name: "Remove" }).press("Enter");
  await page.getByRole("button", { name: "Undo" }).press("Enter");
  await expect(count(page)).toHaveText("1");
  await expect(page.getByText("Loading part models…")).toHaveCount(0);
  expect(requests).toBe(1);
});
