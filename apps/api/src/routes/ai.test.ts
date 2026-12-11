import { afterEach, describe, expect, it } from "vitest";
import { buildApp } from "../app.js";
import { createDatabase } from "../db/client.js";
import { initSchema } from "../db/migrate.js";
import { aiUsageLedger } from "../db/schema.js";
import { FakeAiProvider } from "../infra/fake-ai-provider.js";
import { FakeOAuthVerifier } from "../infra/fake-oauth.js";

function extractCookie(setCookies: string | string[] | undefined): string {
  const list = Array.isArray(setCookies) ? setCookies : setCookies ? [setCookies] : [];
  return list
    .map((c) => c.split(";")[0]?.trim())
    .filter(Boolean)
    .join("; ");
}

describe("M4 BYOK AI API (AES-256-GCM masking, 422 guard, SSE, Map-Reduce, ledger)", () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()?.();
    }
  });

  async function setup() {
    const conn = createDatabase(":memory:");
    await initSchema(conn.client);
    const oauth = new FakeOAuthVerifier();
    const aiProvider = new FakeAiProvider();
    const app = await buildApp({
      db: conn.db,
      oauth,
      aiProvider,
      masterEncryptionKey: "a".repeat(64),
    });
    cleanups.push(async () => {
      await app.close();
      conn.close();
    });

    const login = async (code: string, sub: string, email: string) => {
      oauth.registerCode(code, { googleSub: sub, email, name: email, avatarUrl: null });
      const start = await app.inject({ method: "GET", url: "/api/auth/google" });
      const state = new URL(start.headers.location ?? "").searchParams.get("state") ?? "";
      const cb = await app.inject({
        method: "GET",
        url: `/api/auth/google/callback?code=${code}&state=${state}`,
        headers: { cookie: extractCookie(start.headers["set-cookie"]) },
      });
      return extractCookie(cb.headers["set-cookie"]);
    };

    return { app, db: conn.db, aiProvider, login };
  }

  it("returns 422 AI_NOT_CONFIGURED when BYOK key is not set, and masks key on GET /api/ai/config", async () => {
    const { app, login } = await setup();
    const cookieA = await login("ca", "sub-a", "a@example.com");
    const cookieB = await login("cb", "sub-b", "b@example.com");

    // Without config -> 422
    const assistUnconfigured = await app.inject({
      method: "POST",
      url: "/api/ai/assist",
      headers: { cookie: cookieA },
      payload: { mode: "explain", selection: "Kelly criterion" },
    });
    expect(assistUnconfigured.statusCode).toBe(422);
    expect(assistUnconfigured.json()).toMatchObject({ error: "AI_NOT_CONFIGURED" });

    // Save BYOK config for User A
    const rawKey = "sk-proj-secret12345678908a2f";
    const putRes = await app.inject({
      method: "PUT",
      url: "/api/ai/config",
      headers: { cookie: cookieA },
      payload: {
        provider: "openai",
        model: "gpt-4o-mini",
        apiKey: rawKey,
      },
    });
    expect(putRes.statusCode).toBe(200);
    expect(JSON.stringify(putRes.json())).not.toContain(rawKey);
    expect(putRes.json()).toMatchObject({ maskedApiKey: "sk-proj-...8a2f" });

    // GET /api/ai/config never exposes plaintext
    const getA = await app.inject({
      method: "GET",
      url: "/api/ai/config",
      headers: { cookie: cookieA },
    });
    expect(getA.statusCode).toBe(200);
    expect(JSON.stringify(getA.json())).not.toContain(rawKey);
    expect(getA.json()).toMatchObject({ maskedApiKey: "sk-proj-...8a2f" });

    // Test connection succeeds
    const testRes = await app.inject({
      method: "POST",
      url: "/api/ai/config/test",
      headers: { cookie: cookieA },
    });
    expect(testRes.statusCode).toBe(200);
    expect(testRes.json()).toMatchObject({ ok: true });

    // User B cannot see or use User A's BYOK key (tenant isolation)
    const getB = await app.inject({
      method: "GET",
      url: "/api/ai/config",
      headers: { cookie: cookieB },
    });
    expect(getB.statusCode).toBe(200);
    expect(getB.json()).toEqual({ config: null });
  });

  it("streams SSE chunks with [DONE], runs Map-Reduce for long text, synthesizes atomic cards, and writes ai_usage_ledger", async () => {
    const { app, db, aiProvider, login } = await setup();
    const cookieA = await login("ca", "sub-a", "a@example.com");

    await app.inject({
      method: "PUT",
      url: "/api/ai/config",
      headers: { cookie: cookieA },
      payload: {
        provider: "openai",
        model: "gpt-4o-mini",
        apiKey: "sk-proj-1234567890abcdef",
      },
    });

    // 1. SSE Streaming assist
    const sseRes = await app.inject({
      method: "POST",
      url: "/api/ai/assist",
      headers: { cookie: cookieA },
      payload: { mode: "explain", selection: "Sharpe ratio measures risk-adjusted return." },
    });
    expect(sseRes.statusCode).toBe(200);
    expect(sseRes.headers["content-type"]).toContain("text/event-stream");
    expect(sseRes.body).toContain("data: ");
    expect(sseRes.body).toContain("data: [DONE]");

    // 2. Map-Reduce summarize (long text exceeding maxChunkTokens=60 triggers multiple map calls + 1 reduce)
    const longContent = [
      "Paragraph one ".repeat(20),
      "Paragraph two ".repeat(20),
      "Paragraph three ".repeat(20),
    ].join("\n\n");

    const callsBefore = aiProvider.callCount;
    const sumRes = await app.inject({
      method: "POST",
      url: "/api/ai/summarize",
      headers: { cookie: cookieA },
      payload: {
        scope: "book",
        title: "Long Finance Book",
        content: longContent,
        maxChunkTokens: 60,
      },
    });
    expect(sumRes.statusCode).toBe(200);
    expect(sumRes.headers["content-type"]).toContain("text/event-stream");
    expect(sumRes.body).toContain("data: [DONE]");
    // At least 3 map calls + 1 reduce call
    expect(aiProvider.callCount - callsBefore).toBeGreaterThanOrEqual(4);

    // 3. Synthesize atomic cards
    const synthRes = await app.inject({
      method: "POST",
      url: "/api/ai/synthesize",
      headers: { cookie: cookieA },
      payload: {
        mode: "atomic_cards",
        bookTitle: "Quantitative Trading",
        area: "Finance & Trading",
        highlights: [
          {
            quote: "Half-Kelly reduces volatility dramatically.",
            note: "Apply to live portfolio",
            chapter: "Ch. 6",
          },
        ],
      },
    });
    expect(synthRes.statusCode).toBe(200);
    const synthBody = synthRes.json() as { cards: Array<{ title: string }> };
    expect(synthBody.cards.length).toBeGreaterThanOrEqual(1);

    // Verify usage ledger recorded all 3 AI features
    const ledgerRows = await db.select().from(aiUsageLedger);
    expect(ledgerRows.length).toBe(3);
    expect(ledgerRows.every((r) => r.billingSource === "byok")).toBe(true);

    // Update existing BYOK config, run short single-chunk summary, structured_notes, and invalid 400
    const updateCfg = await app.inject({
      method: "PUT",
      url: "/api/ai/config",
      headers: { cookie: cookieA },
      payload: { provider: "gemini", model: "gemini-2.5-flash", apiKey: "AIzaSyD1234567890xyz" },
    });
    expect(updateCfg.statusCode).toBe(200);
    expect(updateCfg.json()).toMatchObject({ provider: "gemini", maskedApiKey: "AIza...0xyz" });

    const shortSum = await app.inject({
      method: "POST",
      url: "/api/ai/summarize",
      headers: { cookie: cookieA },
      payload: { scope: "chapter", title: "Ch 1", content: "Short chapter text." },
    });
    expect(shortSum.statusCode).toBe(200);
    expect(shortSum.body).toContain("data: [DONE]");

    const structuredRes = await app.inject({
      method: "POST",
      url: "/api/ai/synthesize",
      headers: { cookie: cookieA },
      payload: {
        mode: "structured_notes",
        bookTitle: "Quantitative Trading",
        highlights: [{ quote: "Diversify across uncorrelated strategies." }],
      },
    });
    expect(structuredRes.statusCode).toBe(200);
    expect((structuredRes.json() as { markdown: string }).markdown).toContain("summary");

    expect(
      (
        await app.inject({
          method: "PUT",
          url: "/api/ai/config",
          headers: { cookie: cookieA },
          payload: { provider: "invalid", model: "", apiKey: "" },
        })
      ).statusCode,
    ).toBe(400);

    // 4. Full-page PDF OCR endpoint (/api/ai/ocr-page)
    const ocrPageRes = await app.inject({
      method: "POST",
      url: "/api/ai/ocr-page",
      headers: { cookie: cookieA },
      payload: { imageBase64: "iVBORw0KGgo=", mimeType: "image/png" },
    });
    expect(ocrPageRes.statusCode).toBe(200);
    expect((ocrPageRes.json() as { text: string }).text).toContain("OCR");

    const badOcrPage = await app.inject({
      method: "POST",
      url: "/api/ai/ocr-page",
      headers: { cookie: cookieA },
      payload: { imageBase64: "" },
    });
    expect(badOcrPage.statusCode).toBe(400);

    // 5. GET /api/stats/ai-usage aggregates tokens for User A and isolates User B
    const usageA = await app.inject({
      method: "GET",
      url: "/api/stats/ai-usage",
      headers: { cookie: cookieA },
    });
    expect(usageA.statusCode).toBe(200);
    const usageBodyA = usageA.json() as {
      todayPromptTokens: number;
      todayCompletionTokens: number;
      totalPromptTokens: number;
      totalCompletionTokens: number;
      totalRequests: number;
    };
    expect(usageBodyA.totalRequests).toBeGreaterThanOrEqual(5);
    expect(usageBodyA.totalPromptTokens).toBeGreaterThan(0);
    expect(usageBodyA.todayPromptTokens).toBe(usageBodyA.totalPromptTokens);

    const cookieB = await login("cb-usage", "sub-b-usage", "b-usage@example.com");
    const usageB = await app.inject({
      method: "GET",
      url: "/api/stats/ai-usage",
      headers: { cookie: cookieB },
    });
    expect(usageB.statusCode).toBe(200);
    expect(usageB.json()).toMatchObject({
      todayPromptTokens: 0,
      todayCompletionTokens: 0,
      totalPromptTokens: 0,
      totalCompletionTokens: 0,
      totalRequests: 0,
    });
  });
});
