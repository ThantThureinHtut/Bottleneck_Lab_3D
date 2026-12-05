import { defineConfig } from "@playwright/test";

const host = "127.0.0.1";
const port = 3100;
const baseURL = `http://${host}:${port}`;
const command = process.env.T11_DEV_PLACEHOLDERS === "1" ? "dev" : "start";

export default defineConfig({
  testDir: "tests/e2e",
  use: { baseURL, browserName: "chromium" },
  webServer: {
    command: `npm run ${command} -- --hostname ${host} --port ${port}`,
    env: { AI_ENABLED: "false" },
    url: baseURL,
    reuseExistingServer: false,
  },
});
