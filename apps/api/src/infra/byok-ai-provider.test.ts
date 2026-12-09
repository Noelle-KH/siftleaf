import { describe, expect, it, vi } from "vitest";
import type { DecryptedAiConfig } from "../domain/ports.js";
import { RealByokAiProvider } from "./byok-ai-provider.js";

function makeJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("RealByokAiProvider (OpenAI, Gemini, Claude & OpenAI-compatible)", () => {
  it("supports OpenAI / OpenAI-compatible completeText, streamChat, completeJson, testConnection, and Vision OCR", async () => {
    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      const url = String(input);
      const payload = JSON.parse(String(init?.body ?? "{}")) as {
        stream?: boolean;
        messages?: Array<{ content: unknown }>;
      };
      expect(url).toBe("https://api.openai.com/v1/chat/completions");

      if (payload.stream) {
        const sse =
          'data: {"choices":[{"delta":{"content":"Hello "}}]}\n\n' +
          'data: {"choices":[{"delta":{"content":"Siftleaf"}}]}\n\n' +
          "data: [DONE]\n\n";
        return new Response(sse, {
          status: 200,
          headers: { "content-type": "text/event-stream" },
        });
      }

      const firstContent = payload.messages?.[0]?.content;
      if (Array.isArray(firstContent)) {
        return makeJsonResponse({
          choices: [{ message: { content: "Extracted OCR paragraph" } }],
        });
      }

      const textPrompt = String(firstContent ?? "");
      if (textPrompt.includes("JSON")) {
        return makeJsonResponse({
          choices: [{ message: { content: '```json\n{"cards":[{"title":"A"}]}\n```' } }],
        });
      }

      return makeJsonResponse({
        choices: [{ message: { content: "OpenAI reply" } }],
      });
    });

    const provider = new RealByokAiProvider(fetchMock);
    const cfg: DecryptedAiConfig = {
      provider: "openai",
      baseUrl: null,
      model: "gpt-4o-mini",
      apiKey: "sk-test-123",
    };

    expect(await provider.testConnection(cfg)).toBe(true);
    expect(await provider.completeText([{ role: "user", content: "Hi" }], cfg)).toBe(
      "OpenAI reply",
    );

    const chunks: string[] = [];
    for await (const chunk of provider.streamChat([{ role: "user", content: "Hi" }], cfg)) {
      chunks.push(chunk);
    }
    expect(chunks.join("")).toBe("Hello Siftleaf");

    const parsed = await provider.completeJson(
      "Return JSON",
      (raw) => raw as { cards: Array<{ title: string }> },
      cfg,
    );
    expect(parsed.cards[0]?.title).toBe("A");

    const ocr = await provider.extractTextFromImage("AAAA", "image/png", cfg);
    expect(ocr).toBe("Extracted OCR paragraph");
  });

  it("supports Gemini completeText, streamChat, and Vision OCR", async () => {
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url.includes(":streamGenerateContent")) {
        const sse =
          'data: {"candidates":[{"content":{"parts":[{"text":"Gemini "}]}}]}\n\n' +
          'data: {"candidates":[{"content":{"parts":[{"text":"stream"}]}}]}\n\n';
        return new Response(sse, { status: 200 });
      }
      expect(url).toContain(
        "generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent",
      );
      return makeJsonResponse({
        candidates: [{ content: { parts: [{ text: "Gemini text" }] } }],
      });
    });

    const provider = new RealByokAiProvider(fetchMock);
    const cfg: DecryptedAiConfig = {
      provider: "gemini",
      baseUrl: null,
      model: "gemini-2.0-flash",
      apiKey: "AIza-test",
    };

    expect(await provider.completeText([{ role: "user", content: "Hello" }], cfg)).toBe(
      "Gemini text",
    );
    expect(await provider.extractTextFromImage("BBBB", "image/png", cfg)).toBe("Gemini text");

    const chunks: string[] = [];
    for await (const c of provider.streamChat([{ role: "user", content: "Hi" }], cfg)) {
      chunks.push(c);
    }
    expect(chunks.join("")).toBe("Gemini stream");
  });

  it("supports Claude completeText, Vision OCR, and returns false on 401 testConnection", async () => {
    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      const url = String(input);
      expect(url).toBe("https://api.anthropic.com/v1/messages");
      const headers = init?.headers as Record<string, string>;
      if (headers["x-api-key"] === "bad-key") {
        return makeJsonResponse({ error: "unauthorized" }, 401);
      }
      return makeJsonResponse({
        content: [{ type: "text", text: "Claude reply" }],
      });
    });

    const provider = new RealByokAiProvider(fetchMock);
    const goodCfg: DecryptedAiConfig = {
      provider: "claude",
      baseUrl: null,
      model: "claude-3-5-sonnet-latest",
      apiKey: "sk-ant-valid",
    };
    const badCfg: DecryptedAiConfig = { ...goodCfg, apiKey: "bad-key" };

    expect(
      await provider.completeText(
        [
          { role: "system", content: "Be concise" },
          { role: "user", content: "Hi" },
        ],
        goodCfg,
      ),
    ).toBe("Claude reply");
    expect(await provider.extractTextFromImage("CCCC", "image/png", goodCfg)).toBe("Claude reply");
    const claudeChunks: string[] = [];
    for await (const c of provider.streamChat([{ role: "user", content: "Hi" }], goodCfg)) {
      claudeChunks.push(c);
    }
    expect(claudeChunks.join("")).toBe("Claude reply");
    expect(await provider.testConnection(badCfg)).toBe(false);
  });

  it("propagates HTTP errors from OpenAI, Gemini, and Claude endpoints", async () => {
    const errFetch = vi.fn<typeof fetch>(async () => new Response("fail", { status: 500 }));
    const provider = new RealByokAiProvider(errFetch);

    const openaiCfg: DecryptedAiConfig = {
      provider: "openai_compatible",
      baseUrl: "https://custom.llm.local/v1/",
      model: "llama-3",
      apiKey: "k",
    };
    const geminiCfg: DecryptedAiConfig = {
      provider: "gemini",
      baseUrl: "https://gemini.proxy/v1beta/",
      model: "gemini-2.0-flash",
      apiKey: "k",
    };
    const claudeCfg: DecryptedAiConfig = {
      provider: "claude",
      baseUrl: "https://claude.proxy/v1/",
      model: "claude-3-5-sonnet-latest",
      apiKey: "k",
    };

    await expect(
      provider.completeText([{ role: "user", content: "a" }], openaiCfg),
    ).rejects.toThrow("500");
    await expect(provider.extractTextFromImage("AA", "image/png", openaiCfg)).rejects.toThrow(
      "500",
    );
    await expect(
      provider.completeText([{ role: "user", content: "a" }], geminiCfg),
    ).rejects.toThrow("500");
    await expect(provider.extractTextFromImage("AA", "image/png", geminiCfg)).rejects.toThrow(
      "500",
    );
    await expect(provider.extractTextFromImage("AA", "image/png", claudeCfg)).rejects.toThrow(
      "500",
    );

    const consume = async (it: AsyncIterable<string>) => {
      const out: string[] = [];
      for await (const c of it) out.push(c);
      return out;
    };
    await expect(
      consume(provider.streamChat([{ role: "user", content: "a" }], openaiCfg)),
    ).rejects.toThrow("500");
    await expect(
      consume(provider.streamChat([{ role: "user", content: "a" }], geminiCfg)),
    ).rejects.toThrow("500");

    // Malformed SSE chunks & plain JSON without code fence
    const edgeFetch = vi.fn<typeof fetch>(async (input, init) => {
      const url = String(input);
      if (url.includes(":streamGenerateContent")) {
        return new Response(
          'data: {bad-json}\n\ndata: {"candidates":[{"content":{"parts":[{"text":"ok"}]}}]}',
          {
            status: 200,
          },
        );
      }
      const body = JSON.parse(String(init?.body ?? "{}")) as { stream?: boolean };
      if (body.stream) {
        return new Response('data: {bad-json}\n\ndata: {"choices":[{"delta":{"content":"x"}}]}', {
          status: 200,
        });
      }
      return makeJsonResponse({ choices: [{ message: { content: '{"ok":true}' } }] });
    });
    const edgeProvider = new RealByokAiProvider(edgeFetch);
    expect(
      await consume(edgeProvider.streamChat([{ role: "user", content: "a" }], openaiCfg)),
    ).toEqual(["x"]);
    expect(
      await consume(edgeProvider.streamChat([{ role: "user", content: "a" }], geminiCfg)),
    ).toEqual(["ok"]);
    expect(await edgeProvider.completeJson("p", (r) => r as { ok: boolean }, openaiCfg)).toEqual({
      ok: true,
    });
  });
});
