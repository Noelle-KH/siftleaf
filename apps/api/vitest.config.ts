import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    testTimeout: 15000,
    include: ["src/**/*.test.ts"],
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      exclude: [
        "src/**/*.test.ts",
        "src/server.ts",
        "src/infra/google-oauth.ts",
        "src/infra/local-disk-storage.ts",
      ],
      thresholds: {
        lines: 85,
        branches: 80,
      },
    },
  },
});
