import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  timeout: 30_000,
  retries: 0,
  workers: 1,
  use: {
    baseURL: "http://localhost:5174",
    channel: process.env.PW_CHANNEL ?? "msedge",
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "desktop-1440x900",
      use: { viewport: { width: 1440, height: 900 } },
    },
    {
      name: "mobile-390x844",
      use: { viewport: { width: 390, height: 844 } },
    },
  ],
  webServer: [
    {
      command: "pnpm --filter @siftleaf/api dev",
      url: "http://127.0.0.1:3001/api/health",
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        DATABASE_URL: "file:./e2e-tmp.db",
        LOCAL_STORAGE_DIR: "./e2e-tmp-storage",
        APP_ORIGIN: "http://localhost:5174",
      },
    },
    {
      command: "pnpm --filter @siftleaf/web dev -- --port 5174 --strictPort",
      url: "http://localhost:5174",
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
});
