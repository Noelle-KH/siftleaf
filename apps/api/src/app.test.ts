import { afterEach, describe, expect, it } from "vitest";
import { HealthResponseSchema } from "@siftleaf/shared";
import { buildApp } from "./app.js";
import { createDatabase } from "./db/client.js";

describe("GET /api/health", () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      const fn = cleanups.pop();
      if (fn) await fn();
    }
  });

  it("returns 200 { status: 'ok' } without authentication", async () => {
    const { db, close } = createDatabase(":memory:");
    const app = await buildApp({ db });
    cleanups.push(async () => {
      await app.close();
      close();
    });

    const response = await app.inject({
      method: "GET",
      url: "/api/health",
    });

    expect(response.statusCode).toBe(200);
    const body = HealthResponseSchema.parse(response.json());
    expect(body).toEqual({ status: "ok" });
  });

  it("executes a real SQLite :memory: query via Drizzle client", async () => {
    const { client, close } = createDatabase(":memory:");
    cleanups.push(async () => {
      close();
    });

    const result = await client.execute("SELECT 1 AS value");
    expect(result.rows[0]?.value).toBe(1);
  });

  it("handles CORS credentials and OPTIONS preflight for configured appOrigin", async () => {
    const { db, close } = createDatabase(":memory:");
    const app = await buildApp({ db, appOrigin: "https://siftleaf.pages.dev" });
    cleanups.push(async () => {
      await app.close();
      close();
    });

    const preflight = await app.inject({
      method: "OPTIONS",
      url: "/api/books",
      headers: { origin: "https://siftleaf.pages.dev" },
    });
    expect(preflight.statusCode).toBe(204);
    expect(preflight.headers["access-control-allow-origin"]).toBe("https://siftleaf.pages.dev");
    expect(preflight.headers["access-control-allow-credentials"]).toBe("true");
  });
});
