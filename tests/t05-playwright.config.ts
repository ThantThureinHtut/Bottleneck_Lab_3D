import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./workbench-fixture",
  globalSetup: "./workbench-fixture/build.ts",
  workers: 1,
  use: {
    baseURL: "https://workbench.test",
    browserName: "chromium",
    launchOptions: { args: ["--enable-unsafe-swiftshader"] },
  },
});
