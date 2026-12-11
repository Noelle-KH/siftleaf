import { useCallback, useState } from "react";
import type { AiProviderType, AtomicCardDraft, BookChapterContent } from "@siftleaf/shared";
import { apiUrl } from "../../lib/api";
import { consumeSseResponse } from "../../lib/sse";
import type { NoteAnnotationItem } from "../annotations/NoteItemCard";
import type { ByokSettingsSavePayload } from "../settings/ByokSettingsCard";

export interface AiContextSnapshot {
  textQuote: string;
  chapterTitle: string;
  location: string;
}

export function useAiAssistant(onStatusMessage: (msg: string) => void) {
  const [aiProvider, setAiProvider] = useState<AiProviderType>("openai");
  const [aiBaseUrl, setAiBaseUrl] = useState<string | null>(null);
  const [aiMaskedKey, setAiMaskedKey] = useState<string | null>(null);
  const [aiModelInput, setAiModelInput] = useState("gpt-4o-mini");
  const [aiResponseText, setAiResponseText] = useState<string | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiLastContext, setAiLastContext] = useState<AiContextSnapshot | null>(null);
  const [atomicCards, setAtomicCards] = useState<AtomicCardDraft[]>([]);

  const applyLoadedAiConfig = useCallback(
    (cfg: {
      provider?: AiProviderType;
      baseUrl?: string | null;
      maskedApiKey?: string;
      model?: string;
    }) => {
      if (cfg.provider) setAiProvider(cfg.provider);
      if (cfg.baseUrl !== undefined) setAiBaseUrl(cfg.baseUrl);
      if (cfg.maskedApiKey) setAiMaskedKey(cfg.maskedApiKey);
      if (cfg.model) setAiModelInput(cfg.model);
    },
    [],
  );

  const resetBookAiState = useCallback(() => {
    setAiResponseText(null);
    setAiLastContext(null);
    setAtomicCards([]);
  }, []);

  const askAi = useCallback(
    async (params: {
      mode: "explain" | "translate" | "ask";
      selection: string;
      question?: string;
      bookTitle?: string;
      context?: { chapterTitle: string; location: string };
      fallbackChapter?: BookChapterContent | null;
    }) => {
      setAiBusy(true);
      setAiResponseText("AI 思考中...");
      setAiLastContext({
        textQuote: params.selection,
        chapterTitle: params.context?.chapterTitle ?? params.fallbackChapter?.title ?? "閱讀筆記",
        location:
          params.context?.location ??
          (params.fallbackChapter ? `chapter:${params.fallbackChapter.id}` : "ai:assist"),
      });
      try {
        const res = await fetch(apiUrl("/api/ai/assist"), {
          method: "POST",
          credentials: "include",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            mode: params.mode,
            selection: params.selection,
            question: params.question,
            bookTitle: params.bookTitle,
          }),
        });

        if (res.status === 422) {
          setAiResponseText("尚未設定 BYOK API Key，請先前往「設定」頁填寫金鑰。");
          return;
        }
        if (!res.ok) {
          setAiResponseText(`AI 請求失敗 (${res.status})`);
          return;
        }

        let receivedAny = false;
        const full = await consumeSseResponse(res, (delta) => {
          if (!receivedAny) {
            receivedAny = true;
            setAiResponseText(delta);
          } else {
            setAiResponseText((prev) => `${prev ?? ""}${delta}`);
          }
        });
        if (!full) {
          setAiResponseText("（無回覆內容）");
        }
      } finally {
        setAiBusy(false);
      }
    },
    [],
  );

  const summarize = useCallback(
    async (params: { scope: "chapter" | "book"; title: string; content: string }) => {
      if (!params.content.trim()) {
        onStatusMessage("目前章節尚無可摘要文字（掃描版 PDF 請先點擊「整份轉文字」）。");
        return;
      }

      setAiBusy(true);
      setAiLastContext(null);
      setAiResponseText(
        params.scope === "chapter" ? "正在生成本章摘要..." : "正在執行全書摘要 (Map-Reduce)...",
      );
      try {
        const res = await fetch(apiUrl("/api/ai/summarize"), {
          method: "POST",
          credentials: "include",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(params),
        });
        if (res.status === 422) {
          setAiResponseText("尚未設定 BYOK API Key，請先前往「設定」頁填寫金鑰。");
          return;
        }
        if (!res.ok) {
          setAiResponseText(`AI 摘要失敗 (${res.status})`);
          return;
        }
        let receivedAny = false;
        const full = await consumeSseResponse(res, (delta) => {
          if (!receivedAny) {
            receivedAny = true;
            setAiResponseText(delta);
          } else {
            setAiResponseText((prev) => `${prev ?? ""}${delta}`);
          }
        });
        if (!full) setAiResponseText("（無摘要內容）");
      } finally {
        setAiBusy(false);
      }
    },
    [onStatusMessage],
  );

  const synthesizeAtomicCards = useCallback(
    async (params: {
      bookTitle: string;
      area?: string | null;
      annotations: readonly NoteAnnotationItem[];
      fallbackChapter?: BookChapterContent | null;
      fallbackDemoChapter: BookChapterContent;
    }) => {
      const highlights: Array<{
        quote: string;
        note: string | undefined;
        chapter: string | undefined;
      }> = params.annotations
        .filter((a) => Boolean(a.textQuote || a.noteMarkdown))
        .map((a) => ({
          quote: a.textQuote ?? a.noteMarkdown ?? "",
          note: a.noteMarkdown ?? undefined,
          chapter: a.chapterTitle ?? undefined,
        }));

      if (highlights.length === 0) {
        highlights.push({
          quote: params.fallbackChapter?.text?.slice(0, 280) ?? params.fallbackDemoChapter.text,
          note: undefined,
          chapter: params.fallbackChapter?.title ?? params.fallbackDemoChapter.title,
        });
      }

      setAiBusy(true);
      onStatusMessage("正在由 AI 拆解原子卡片草稿...");
      try {
        const res = await fetch(apiUrl("/api/ai/synthesize"), {
          method: "POST",
          credentials: "include",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            mode: "atomic_cards",
            bookTitle: params.bookTitle,
            area: params.area ?? undefined,
            highlights,
          }),
        });
        if (res.status === 422) {
          onStatusMessage("尚未設定 BYOK API Key，請先前往「設定」頁儲存金鑰。");
          return;
        }
        if (!res.ok) {
          onStatusMessage(`AI 原子卡片拆解失敗 (${res.status})`);
          return;
        }
        const data = (await res.json()) as { cards?: AtomicCardDraft[] };
        const cards = data.cards ?? [];
        setAtomicCards(cards);
        onStatusMessage(`已生成 ${cards.length} 張原子卡片，可於 Obsidian 匯出預覽查看`);
      } finally {
        setAiBusy(false);
      }
    },
    [onStatusMessage],
  );

  const ocrAnnotation = useCallback(
    async (annotationId: string): Promise<string | null> => {
      onStatusMessage("正在辨識截圖文字 (AI OCR)...");
      const res = await fetch(apiUrl("/api/ai/ocr"), {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ annotationId }),
      });
      if (res.status === 422) {
        onStatusMessage("尚未設定 BYOK API Key，請先至「設定」頁儲存金鑰後再使用 AI OCR。");
        return null;
      }
      if (res.ok) {
        const data = (await res.json()) as { text: string };
        onStatusMessage("已完成圖片文字辨識並寫入筆記");
        return data.text;
      }
      onStatusMessage(`圖片文字辨識失敗 (${res.status})`);
      return null;
    },
    [onStatusMessage],
  );

  const saveAiKey = useCallback(
    async (payload: ByokSettingsSavePayload) => {
      const res = await fetch(apiUrl("/api/ai/config"), {
        method: "PUT",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          provider?: AiProviderType;
          baseUrl?: string | null;
          model?: string;
          maskedApiKey: string;
        };
        if (data.provider) setAiProvider(data.provider);
        setAiBaseUrl(data.baseUrl ?? null);
        if (data.model) setAiModelInput(data.model);
        setAiMaskedKey(data.maskedApiKey);
        onStatusMessage(`BYOK Key 已加密儲存（${data.maskedApiKey}）`);
      } else {
        onStatusMessage(`BYOK 設定儲存失敗 (${res.status})`);
      }
    },
    [onStatusMessage],
  );

  const testAiConnection = useCallback(async (): Promise<{ ok: boolean; message: string }> => {
    const res = await fetch(apiUrl("/api/ai/config/test"), {
      method: "POST",
      credentials: "include",
    });
    if (res.status === 422) {
      return { ok: false, message: "尚未設定 BYOK API Key，請先儲存金鑰。" };
    }
    if (!res.ok) {
      return { ok: false, message: `連線測試失敗 (${res.status})` };
    }
    const data = (await res.json()) as { ok?: boolean };
    return data.ok
      ? { ok: true, message: "連線測試成功，AI 供應商可正常回應。" }
      : { ok: false, message: "連線測試未通過，請確認模型名稱與金鑰權限。" };
  }, []);

  return {
    aiProvider,
    aiBaseUrl,
    aiMaskedKey,
    aiModelInput,
    aiResponseText,
    aiBusy,
    aiLastContext,
    atomicCards,
    applyLoadedAiConfig,
    resetBookAiState,
    askAi,
    summarize,
    synthesizeAtomicCards,
    ocrAnnotation,
    saveAiKey,
    testAiConnection,
  };
}
