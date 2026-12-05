import { expect, test } from "@playwright/test";

declare global {
  interface Window { workbenchFrames: number[] }
}

// On the demo Mac, measure the visible browser and record the actual graphics backend.
test.use({ channel: "chromium", headless: process.platform !== "darwin", deviceScaleFactor: 2 });

function percentile(sorted: number[], quantile: number) {
  return sorted[Math.max(0, Math.ceil(sorted.length * quantile) - 1)] ?? null;
}

test("records model transfers and actual WebGL frames during a 30-second orbit", async ({ page }, info) => {
  test.setTimeout(80_000);
  const failures: string[] = [];
  page.on("pageerror", (error) => failures.push(error.message));
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    const { url } = message.location();
    failures.push(url ? `${url} — ${message.text()}` : message.text());
  });
  page.on("response", (response) => { if (response.status() === 404) failures.push(`404 ${response.url()}`); });

  await page.addInitScript(() => {
    const frames: number[] = [];
    window.workbenchFrames = frames;
    let frame: number | null = null;
    const requestFrame = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (callback) => requestFrame((timestamp) => {
      const previous = frame;
      frame = timestamp;
      try { callback(timestamp); }
      finally { frame = previous; }
    });
    if (typeof WebGL2RenderingContext === "undefined") return;
    const prototype = WebGL2RenderingContext.prototype;
    for (const key of ["drawArrays", "drawElements", "drawArraysInstanced", "drawElementsInstanced"] as const) {
      const draw = prototype[key] as (...args: number[]) => void;
      prototype[key] = function (this: WebGL2RenderingContext, ...args: number[]) {
        if (frame !== null && frame !== frames.at(-1) && this.canvas instanceof HTMLCanvasElement
          && this.canvas.closest("[data-workbench-viewport]")) frames.push(frame);
        draw.apply(this, args);
      };
    }
  });

  await page.bringToFront();
  await page.goto("/lab/mission-repair-no-display");
  const canvas = page.locator("[data-workbench-viewport] canvas");
  await expect(canvas).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Zoom in" })).toBeEnabled();
  await expect(page.getByText("Loading part models…")).toHaveCount(0);
  const workbenchReadyMs = await page.evaluate(() => performance.now());
  const modelNotes = page.getByText("About the 3D models", { exact: true });
  if (await modelNotes.isVisible()) await modelNotes.click();
  const placeholders = await page.getByText("Some parts use development placeholders.", { exact: true }).isVisible();
  const schematics = await page.getByText("Some parts use schematic 3D models.", { exact: true }).isVisible();
  const unavailable = await page.getByText(/Some 3D models are unavailable/).isVisible();
  const assets = await page.evaluate(() => performance.getEntriesByType("resource")
    .filter((entry): entry is PerformanceResourceTiming => entry instanceof PerformanceResourceTiming
      && new URL(entry.name).pathname.startsWith("/models/"))
    .map((entry) => ({
      path: new URL(entry.name).pathname, payloadBytes: entry.decodedBodySize,
      transferBytes: entry.transferSize, durationMs: entry.duration,
    })));
  const scene = schematics ? "GLBs and schematic parts"
    : placeholders ? "development placeholders" : unavailable ? "production fallback" : "approved GLBs";
  expect(assets.map(({ path }) => path)).toEqual(expect.arrayContaining([
    "/models/case-atx.v1.glb", "/models/gpu-rtx4060.v1.glb", "/models/psu-atx.v1.glb",
  ]));
  expect(assets.every(({ payloadBytes }) => payloadBytes > 0)).toBe(true);

  await canvas.scrollIntoViewIfNeeded();
  const graphics = await canvas.evaluate((element: HTMLCanvasElement) => {
    const gl = element.getContext("webgl2");
    const debug = gl?.getExtension("WEBGL_debug_renderer_info");
    return {
      renderer: debug ? gl?.getParameter(debug.UNMASKED_RENDERER_WEBGL) as string : null,
      pixelWidth: element.width,
      pixelHeight: element.height,
      antialias: gl?.getContextAttributes()?.antialias ?? null,
    };
  });
  const bounds = (await canvas.boundingBox())!;
  const x = bounds.x + bounds.width / 2;
  const y = bounds.y + bounds.height / 2;
  const distance = Math.min(bounds.width / 4, 90);
  // Drive OrbitControls on browser frames. A synthetic pointer never occupies the
  // desktop mouse or loses native pointer capture when another window takes focus.
  const orbit = await canvas.evaluate(async (element, { x, y, distance }) => {
    const pointerId = 999;
    // Keep desktop mouse activity from joining this synthetic pointer sequence.
    const blockDesktopPointer = (event: Event) => {
      if ((event as PointerEvent).pointerId !== pointerId) event.stopImmediatePropagation();
    };
    const pointerEvents = ["pointerdown", "pointermove", "pointerup", "pointercancel"];
    for (const type of pointerEvents) document.addEventListener(type, blockDesktopPointer, true);
    const capture = element.setPointerCapture;
    const release = element.releasePointerCapture;
    element.setPointerCapture = (id) => { if (id !== pointerId) capture.call(element, id); };
    element.releasePointerCapture = (id) => { if (id !== pointerId) release.call(element, id); };
    function dispatch(type: string, clientX: number, clientY: number) {
      element.dispatchEvent(new PointerEvent(type, {
        bubbles: true, pointerId, pointerType: "mouse", isPrimary: true, clientX, clientY,
        buttons: type === "pointerup" ? 0 : 1, button: type === "pointermove" ? -1 : 0,
      }));
    }
    const nextFrame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve));
    dispatch("pointerdown", x - distance, y);
    try {
      const start = await nextFrame();
      let measuredStart: number | undefined;
      let inputFrames = 0;
      for (let timestamp = start; ; timestamp = await nextFrame()) {
        const elapsed = timestamp - start;
        if (measuredStart === undefined && elapsed >= 2_000) {
          measuredStart = timestamp;
          window.workbenchFrames.length = 0;
        }
        if (measuredStart !== undefined && timestamp - measuredStart >= 30_000) {
          const framesBySecond = Array.from({ length: 30 }, () => 0);
          for (const frame of window.workbenchFrames) {
            const second = Math.floor((frame - measuredStart) / 1_000);
            if (second >= 0 && second < framesBySecond.length) framesBySecond[second]++;
          }
          return { durationMs: timestamp - measuredStart, inputFrames, framesBySecond };
        }
        const phase = elapsed * (2 * Math.PI / 1_600);
        dispatch("pointermove", x - distance * Math.cos(phase), y + 16 * Math.sin(phase));
        if (measuredStart !== undefined) inputFrames++;
      }
    } finally {
      dispatch("pointerup", x, y);
      element.setPointerCapture = capture;
      element.releasePointerCapture = release;
      for (const type of pointerEvents) document.removeEventListener(type, blockDesktopPointer, true);
    }
  }, { x, y, distance });
  const timestamps = await page.evaluate(() => window.workbenchFrames.slice());
  const intervals = timestamps.slice(1).map((time, index) => time - timestamps[index]).sort((a, b) => a - b);
  const medianFrameMs = percentile(intervals, 0.5);
  const p95FrameMs = percentile(intervals, 0.95);
  // Allow the deliberate camera damping to finish before measuring idle redraw.
  await page.waitForTimeout(2_000);
  const idleDrawFrames = await page.evaluate(async () => {
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    const before = window.workbenchFrames.length;
    await new Promise((resolve) => setTimeout(resolve, 1_000));
    return window.workbenchFrames.length - before;
  });
  const medianFps = medianFrameMs ? 1000 / medianFrameMs : null;
  const averageDrawFps = timestamps.length * 1_000 / orbit.durationMs;
  await info.attach("T11 workbench measurements", {
    contentType: "application/json",
    body: JSON.stringify({
      scene, graphics, workbenchReadyMs, assets, orbit, drawFrames: timestamps.length, averageDrawFps,
      medianFps, p95FrameMs, maxFrameGapMs: intervals.at(-1), idleDrawFrames, failures,
    }, null, 2),
  });
  expect(medianFps).not.toBeNull();
  expect(medianFps!).toBeGreaterThanOrEqual(45);
  expect(p95FrameMs!).toBeLessThanOrEqual(33);
  expect(Math.min(...orbit.framesBySecond)).toBeGreaterThan(0);
  expect(idleDrawFrames).toBe(0);
  expect(failures).toEqual([]);
});
