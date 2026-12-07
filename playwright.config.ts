import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./browser",
  testMatch: "**/*.spec.ts",
  fullyParallel: false,
  timeout: 180_000,
  retries: 0,
  use: {
    baseURL: process.env.FUNDORA_BROWSER_URL || "http://127.0.0.1:3030",
    browserName: "chromium",
    launchOptions: { executablePath: process.env.FUNDORA_CHROMIUM },
    trace: "retain-on-failure",
  },
});
