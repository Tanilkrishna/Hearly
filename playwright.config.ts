import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests/e2e",
  use: { baseURL: "http://127.0.0.1:3100", launchOptions: { ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? {executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE}:{}), args:["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream"] } },
  webServer: { command: "pnpm start --port 3100 --hostname 127.0.0.1", url: "http://127.0.0.1:3100/api/health/live", reuseExistingServer: false, timeout: 120000 },
});
