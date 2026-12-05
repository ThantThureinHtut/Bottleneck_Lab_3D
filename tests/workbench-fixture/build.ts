import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";

export default async function buildFixture() {
  const production = process.env.T05_BROWSER_PRODUCTION === "1";
  const out = await mkdtemp(resolve(tmpdir(), "bottleneck-t05-"));
  const cleanup = () => rm(out, { recursive: true, force: true });
  try {
    const { build } = await import("vite");
    await build({
      root: resolve(__dirname),
      logLevel: "warn",
      define: { "process.env.NODE_ENV": JSON.stringify(production ? "production" : "development") },
      build: { outDir: out, chunkSizeWarningLimit: 1500, emptyOutDir: true },
    });
    process.env.T05_FIXTURE_BUILD_DIR = out;
    return cleanup;
  } catch (error) {
    await cleanup();
    throw error;
  }
}
