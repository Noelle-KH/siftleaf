import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useAiAssistant } from "./useAiAssistant";

function makeSseResponse(chunks: string[], status = 200): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(encoder.encode(chunk));
      }
      controller.close();
    },
  });
  return new Response(stream, {
    status,
    headers: { "content-type": "text/event-stream" },
  });
}

describe("useAiAssistant", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("applies loaded config, resets book state, and streams askAi / summarize SSE responses", async () => {
    const fetchMock = vi
      .fn()
      // askAi 200 SSE
      .mockResolvedValueOnce(
        makeSseResponse([
          'data: {"delta":"Hello "}\n\n',
          'data: {"delta":"World"}\n\n',
          "data: [DONE]\n\n",
        ]),
      )
      // askAi 422
      .mockResolvedValueOnce(new Response(null, { status: 422 }))
      // summarize chapter 200 SSE
      .mockResolvedValueOnce(makeSseResponse(['data: {"delta":"Summary"}\n\n', "data: [DONE]\n\n"]))
      // summarize book 500
      .mockResolvedValueOnce(new Response(null, { status: 500 }));

    vi.stubGlobal("fetch", fetchMock);

    const onStatus = vi.fn();
    const { result } = renderHook(() => useAiAssistant(onStatus));

    act(() => {
      result.current.applyLoadedAiConfig({
        provider: "gemini",
        baseUrl: null,
        maskedApiKey: "AIza...1234",
        model: "gemini-2.5-flash",
      });
    });
    expect(result.current.aiProvider).toBe("gemini");
    expect(result.current.aiMaskedKey).toBe("AIza...1234");
    expect(result.current.aiModelInput).toBe("gemini-2.5-flash");

    await act(async () => {
      await result.current.askAi({
        mode: "explain",
        selection: "Compounding",
        bookTitle: "Finance",
        context: { chapterTitle: "Ch 1", location: "chapter:ch1" },
      });
    });
    expect(result.current.aiResponseText).toBe("Hello World");
    expect(result.current.aiLastContext).toEqual({
      textQuote: "Compounding",
      chapterTitle: "Ch 1",
      location: "chapter:ch1",
    });

    await act(async () => {
      await result.current.askAi({ mode: "translate", selection: "Text" });
    });
    expect(result.current.aiResponseText).toContain("尚未設定 BYOK API Key");

    // Empty content guard for summarize
    await act(async () => {
      await result.current.summarize({ scope: "chapter", title: "Ch 1", content: "   " });
    });
    expect(onStatus).toHaveBeenCalledWith(expect.stringContaining("尚無可摘要文字"));

    await act(async () => {
      await result.current.summarize({ scope: "chapter", title: "Ch 1", content: "Body" });
    });
    expect(result.current.aiResponseText).toBe("Summary");

    await act(async () => {
      await result.current.summarize({ scope: "book", title: "Book", content: "Body" });
    });
    expect(result.current.aiResponseText).toBe("AI 摘要失敗 (500)");

    act(() => {
      result.current.resetBookAiState();
    });
    expect(result.current.aiResponseText).toBeNull();
    expect(result.current.aiLastContext).toBeNull();
    expect(result.current.atomicCards).toEqual([]);
  });

  it("handles synthesizeAtomicCards, ocrAnnotation, saveAiKey, and testAiConnection", async () => {
    const fetchMock = vi
      .fn()
      // synthesizeAtomicCards 200
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            cards: [{ title: "Card 1", tags: ["quant"], coreInsight: "Insight", source: "Ch 1" }],
          }),
          { status: 200 },
        ),
      )
      // ocrAnnotation 422
      .mockResolvedValueOnce(new Response(null, { status: 422 }))
      // ocrAnnotation 200
      .mockResolvedValueOnce(new Response(JSON.stringify({ text: "OCR text" }), { status: 200 }))
      // saveAiKey 200
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            provider: "openai_compatible",
            baseUrl: "https://api.example.com/v1",
            model: "custom-model",
            maskedApiKey: "sk-...9999",
          }),
          { status: 200 },
        ),
      )
      // testAiConnection 422
      .mockResolvedValueOnce(new Response(null, { status: 422 }))
      // testAiConnection 200 ok:true
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }));

    vi.stubGlobal("fetch", fetchMock);

    const onStatus = vi.fn();
    const { result } = renderHook(() => useAiAssistant(onStatus));

    await act(async () => {
      await result.current.synthesizeAtomicCards({
        bookTitle: "Book",
        area: "Finance",
        annotations: [],
        fallbackDemoChapter: { id: "ch1", title: "Ch 1", text: "Fallback text" },
      });
    });
    expect(result.current.atomicCards).toHaveLength(1);
    expect(onStatus).toHaveBeenCalledWith(expect.stringContaining("已生成 1 張原子卡片"));

    let ocrText: string | null = null;
    await act(async () => {
      ocrText = await result.current.ocrAnnotation("a1");
    });
    expect(ocrText).toBeNull();

    await act(async () => {
      ocrText = await result.current.ocrAnnotation("a1");
    });
    expect(ocrText).toBe("OCR text");

    await act(async () => {
      await result.current.saveAiKey({
        provider: "openai_compatible",
        baseUrl: "https://api.example.com/v1",
        model: "custom-model",
        apiKey: "sk-secret9999",
      });
    });
    expect(result.current.aiMaskedKey).toBe("sk-...9999");

    let testRes = { ok: true, message: "" };
    await act(async () => {
      testRes = await result.current.testAiConnection();
    });
    expect(testRes.ok).toBe(false);

    await act(async () => {
      testRes = await result.current.testAiConnection();
    });
    expect(testRes.ok).toBe(true);
  });
});
