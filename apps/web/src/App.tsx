import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  DEFAULT_USER_PREFERENCES,
  ReadingIdleTimer,
  slugifyFilename,
  type AiProviderType,
  type AtomicCardDraft,
  type Book,
  type BookChapterContent,
  type BookStatus,
  type HighlightColorKey,
  type ReadingStats,
  type Rect2D,
  type UpdatePreferencesInput,
  type User,
  type UserPreferences,
} from "@siftleaf/shared";
import { SiftleafLogo } from "./design-system/SiftleafLogo";
import { AppearanceProvider, useAppearance } from "./design-system/theme";
import { BookSummaryEditor } from "./features/annotations/BookSummaryEditor";
import { NoteItemCard, type NoteAnnotationItem } from "./features/annotations/NoteItemCard";
import { LoginView } from "./features/auth/LoginView";
import {
  ObsidianExportModal,
  type ExportRequestPayload,
} from "./features/export/ObsidianExportModal";
import { LibraryView } from "./features/library/LibraryView";
import { UploadBookModal } from "./features/library/UploadBookModal";
import { parseEpubToChapters } from "./features/reader/epubParser";
import { convertPdfToTextChapters, PdfReaderCanvas } from "./features/reader/PdfReaderCanvas";
import { ReaderShell } from "./features/reader/ReaderShell";
import {
  ByokSettingsCard,
  type ByokSettingsSavePayload,
} from "./features/settings/ByokSettingsCard";
import { PreferencesPanel } from "./features/settings/PreferencesPanel";
import { StatsDashboard } from "./features/stats/StatsDashboard";
import { API_BASE_URL, apiUrl } from "./lib/api";
import { consumeSseResponse } from "./lib/sse";

type ActiveTab = "library" | "reader" | "stats" | "settings";
type AnnotationDto = NoteAnnotationItem;

const DEMO_CHAPTERS: BookChapterContent[] = [
  {
    id: "ch1",
    title: "Chapter 1: Focus First",
    text: "Deep work requires uninterrupted focus blocks. Siftleaf opens every book in Focus Mode with both sidebars collapsed so you can stay immersed in the text.",
  },
  {
    id: "ch2",
    title: "Chapter 2: Distill to Obsidian",
    text: "Highlight key insights using your 5 custom semantic colors, add personal reflections, and export directly into clean Markdown or atomic cards for your Obsidian vault.",
  },
];

const EMPTY_STATS: ReadingStats = {
  todaySeconds: 0,
  weekSeconds: 0,
  monthSeconds: 0,
  totalSeconds: 0,
  completedBooksCount: 0,
  totalBooksCount: 0,
};

const STATUS_DISPLAY: Record<BookStatus, string> = {
  inbox: "Inbox",
  later: "Later",
  archive: "Archive",
};

function parsePdfPageFromLocation(location: string | null | undefined): number {
  if (!location) return 1;
  const match = location.match(/(?:page|pdf-text|pdf-page|chapter:pdf-text)[:-](\d+)/);
  if (match?.[1]) {
    const n = Number(match[1]);
    if (Number.isFinite(n) && n >= 1) return n;
  }
  return 1;
}

export interface AppProps {
  initialUser?: User | null;
  skipInitialFetch?: boolean;
}

function Workbench({ initialUser, skipInitialFetch = false }: AppProps) {
  const { setTheme, setAccent, setFontFamily, setFontSize, setLineHeight } = useAppearance();
  const [user, setUser] = useState<User | null>(initialUser ?? null);
  const [authChecked, setAuthChecked] = useState(skipInitialFetch || initialUser !== undefined);
  const [activeTab, setActiveTab] = useState<ActiveTab>("library");

  const [preferences, setPreferences] = useState<UserPreferences>(DEFAULT_USER_PREFERENCES);
  const [books, setBooks] = useState<Book[]>([]);
  const [selectedBookId, setSelectedBookId] = useState<string | null>(null);
  const [epubChapters, setEpubChapters] = useState<BookChapterContent[] | null>(null);
  const [pdfChapters, setPdfChapters] = useState<BookChapterContent[]>([]);
  const [pdfTextCache, setPdfTextCache] = useState<Record<string, BookChapterContent[]>>({});
  const [pdfTextViewActive, setPdfTextViewActive] = useState(false);
  const [pdfConvertingText, setPdfConvertingText] = useState(false);
  const [pdfJumpPage, setPdfJumpPage] = useState<number | undefined>(undefined);
  const [chapterJump, setChapterJump] = useState<{ id: string; seq: number } | null>(null);
  const [annotations, setAnnotations] = useState<AnnotationDto[]>([]);
  const [noteColorFilter, setNoteColorFilter] = useState<HighlightColorKey | "all">("all");
  const [stats, setStats] = useState<ReadingStats>(EMPTY_STATS);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const sessionStartRef = useRef<number>(Date.now());
  const idleTimerRef = useRef<ReadingIdleTimer | null>(null);

  // Auto-dismiss status toast after 3.5 seconds
  useEffect(() => {
    if (!statusMessage) return;
    const timer = window.setTimeout(() => {
      setStatusMessage(null);
    }, 3500);
    return () => window.clearTimeout(timer);
  }, [statusMessage]);

  // BYOK AI form & assistant state
  const [aiProvider, setAiProvider] = useState<AiProviderType>("openai");
  const [aiBaseUrl, setAiBaseUrl] = useState<string | null>(null);
  const [aiMaskedKey, setAiMaskedKey] = useState<string | null>(null);
  const [aiModelInput, setAiModelInput] = useState("gpt-4o-mini");
  const [aiResponseText, setAiResponseText] = useState<string | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiLastContext, setAiLastContext] = useState<{
    textQuote: string;
    chapterTitle: string;
    location: string;
  } | null>(null);
  const [atomicCards, setAtomicCards] = useState<AtomicCardDraft[]>([]);
  const [activeChapterObj, setActiveChapterObj] = useState<BookChapterContent | null>(null);

  const loadWorkspaceData = useCallback(async () => {
    const [prefsRes, booksRes, statsRes, aiRes] = await Promise.all([
      fetch(apiUrl("/api/preferences"), { credentials: "include" }),
      fetch(apiUrl("/api/books"), { credentials: "include" }),
      fetch(apiUrl("/api/stats"), { credentials: "include" }),
      fetch(apiUrl("/api/ai/config"), { credentials: "include" }),
    ]);

    if (prefsRes.ok) {
      const prefs = (await prefsRes.json()) as UserPreferences;
      setPreferences(prefs);
      setTheme(prefs.theme);
      setAccent(prefs.accentColor);
      setFontFamily(prefs.fontFamily);
      setFontSize(prefs.fontSize);
      setLineHeight(prefs.lineHeight);
    }
    if (booksRes.ok) {
      const list = (await booksRes.json()) as Book[];
      setBooks(list);
      if (list[0] && !selectedBookId) {
        setSelectedBookId(list[0].id);
      }
    }
    if (statsRes.ok) {
      setStats((await statsRes.json()) as ReadingStats);
    }
    if (aiRes.ok) {
      const cfg = (await aiRes.json()) as {
        provider?: AiProviderType;
        baseUrl?: string | null;
        maskedApiKey?: string;
        model?: string;
      };
      if (cfg.provider) setAiProvider(cfg.provider);
      if (cfg.baseUrl !== undefined) setAiBaseUrl(cfg.baseUrl);
      if (cfg.maskedApiKey) setAiMaskedKey(cfg.maskedApiKey);
      if (cfg.model) setAiModelInput(cfg.model);
    }
  }, [selectedBookId, setAccent, setFontFamily, setFontSize, setLineHeight, setTheme]);

  useEffect(() => {
    if (skipInitialFetch) return;
    let active = true;
    (async () => {
      try {
        const res = await fetch(apiUrl("/api/auth/me"), { credentials: "include" });
        if (!active) return;
        if (res.ok) {
          const data = (await res.json()) as { user: User };
          setUser(data.user);
          await loadWorkspaceData();
        } else {
          setUser(null);
        }
      } catch {
        if (active) setUser(null);
      } finally {
        if (active) setAuthChecked(true);
      }
    })();
    return () => {
      active = false;
    };
  }, [skipInitialFetch, loadWorkspaceData]);

  const activeBook = useMemo(
    () => books.find((b) => b.id === selectedBookId) ?? null,
    [books, selectedBookId],
  );

  // Automatic active reading session tracker (flushes every 15s and on leaving reader)
  const flushReadingSession = useCallback(async (bookId: string) => {
    const timer = idleTimerRef.current;
    if (!timer) return;
    const now = Date.now();
    const durationSeconds = timer.flush(now);
    if (durationSeconds < 1) return;

    const startedAt = sessionStartRef.current;
    sessionStartRef.current = now;
    await fetch(apiUrl("/api/reading-sessions"), {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        bookId,
        startedAt,
        endedAt: now,
        durationSeconds,
      }),
    }).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (skipInitialFetch || activeTab !== "reader" || !selectedBookId) {
      return;
    }
    const now = Date.now();
    sessionStartRef.current = now;
    const timer = new ReadingIdleTimer({ idleThresholdMs: 120_000, initialNowMs: now });
    idleTimerRef.current = timer;

    const onActivity = () => timer.recordActivity(Date.now());
    const onVisibility = () => timer.setVisible(!document.hidden, Date.now());

    window.addEventListener("mousemove", onActivity, { passive: true });
    window.addEventListener("keydown", onActivity);
    window.addEventListener("scroll", onActivity, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);

    const intervalId = window.setInterval(() => {
      void flushReadingSession(selectedBookId);
    }, 15_000);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("mousemove", onActivity);
      window.removeEventListener("keydown", onActivity);
      window.removeEventListener("scroll", onActivity);
      document.removeEventListener("visibilitychange", onVisibility);
      void flushReadingSession(selectedBookId);
      idleTimerRef.current = null;
    };
  }, [skipInitialFetch, activeTab, selectedBookId, flushReadingSession]);

  // When an uploaded EPUB is active, parse its real chapters from /api/books/:id/file
  useEffect(() => {
    if (skipInitialFetch || !activeBook || activeBook.format !== "epub") {
      setEpubChapters(null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(apiUrl(`/api/books/${activeBook.id}/file`), {
          credentials: "include",
        });
        if (!res.ok || cancelled) return;
        const parsed = await parseEpubToChapters(await res.arrayBuffer());
        if (!cancelled && parsed.length > 0) {
          setEpubChapters(parsed);
        }
      } catch {
        if (!cancelled) setEpubChapters(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [activeBook, skipInitialFetch]);

  const loadAnnotations = useCallback(async (bookId: string) => {
    const res = await fetch(apiUrl(`/api/books/${bookId}/annotations`), { credentials: "include" });
    if (res.ok) {
      setAnnotations((await res.json()) as AnnotationDto[]);
    }
  }, []);

  const handleUploadBook = async (payload: {
    file: File;
    title: string;
    author: string;
  }): Promise<string | void> => {
    const formData = new FormData();
    formData.append("file", payload.file);
    formData.append("title", payload.title);
    if (payload.author) formData.append("author", payload.author);

    const res = await fetch(apiUrl("/api/books"), {
      method: "POST",
      credentials: "include",
      body: formData,
    });
    if (res.ok) {
      const created = (await res.json()) as Book;
      setBooks((prev) => [created, ...prev]);
      setSelectedBookId(created.id);
      setStatusMessage(`已上傳：${created.title}`);
      return created.id;
    } else {
      const err = (await res.json()) as { error?: string };
      setStatusMessage(`上傳失敗：${err.error ?? res.status}`);
    }
  };

  const handleUpdatePreferences = async (patch: UpdatePreferencesInput) => {
    setPreferences((prev) => ({ ...prev, ...patch }));
    if (patch.theme) setTheme(patch.theme);
    if (patch.accentColor) setAccent(patch.accentColor);
    if (patch.fontFamily) setFontFamily(patch.fontFamily);
    if (typeof patch.fontSize === "number") setFontSize(patch.fontSize);
    if (typeof patch.lineHeight === "number") setLineHeight(patch.lineHeight);

    const res = await fetch(apiUrl("/api/preferences"), {
      method: "PATCH",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      setPreferences((await res.json()) as UserPreferences);
    }
  };

  const handleChangeBookStatus = async (bookId: string, status: BookStatus) => {
    const target = books.find((b) => b.id === bookId);
    const res = await fetch(apiUrl(`/api/books/${bookId}`), {
      method: "PATCH",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      const updated = (await res.json()) as Book;
      setBooks((prev) => prev.map((b) => (b.id === bookId ? updated : b)));
      setStatusMessage(`已將「${target?.title ?? "書籍"}」移至 ${STATUS_DISPLAY[status]}`);
    } else {
      setStatusMessage(`狀態更新失敗 (${res.status})`);
    }
  };

  const handleDeleteBook = async (bookId: string) => {
    const res = await fetch(apiUrl(`/api/books/${bookId}`), {
      method: "DELETE",
      credentials: "include",
    });
    if (res.ok) {
      setBooks((prev) => prev.filter((b) => b.id !== bookId));
      if (selectedBookId === bookId) {
        setSelectedBookId(null);
        setAnnotations([]);
      }
      setStatusMessage("已刪除書籍");
    }
  };

  const handleOpenBook = async (bookId: string) => {
    const target = books.find((b) => b.id === bookId) ?? null;
    setSelectedBookId(bookId);
    setPdfChapters([]);
    setPdfJumpPage(undefined);
    setNoteColorFilter("all");
    setAiResponseText(null);
    setAiLastContext(null);
    setAtomicCards([]);
    setActiveTab("reader");

    const shouldRestoreTextView =
      target?.format === "pdf" && Boolean(target.lastLocation?.startsWith("pdf-text:"));

    if (shouldRestoreTextView && target) {
      const cached = pdfTextCache[bookId];
      if (cached && cached.length > 0) {
        setPdfChapters(cached);
        setPdfTextViewActive(true);
      } else {
        setPdfTextViewActive(false);
        setPdfConvertingText(true);
        try {
          const result = await convertPdfToTextChapters(apiUrl(`/api/books/${bookId}/file`));
          if (!result.needsApiKey && result.chapters.length > 0) {
            setPdfTextCache((prev) => ({ ...prev, [bookId]: result.chapters }));
            setPdfChapters(result.chapters);
            setPdfTextViewActive(true);
          }
        } catch {
          setPdfTextViewActive(false);
        } finally {
          setPdfConvertingText(false);
        }
      }
    } else {
      setPdfTextViewActive(false);
    }

    await loadAnnotations(bookId);
  };

  const handleTogglePdfTextView = async () => {
    if (!activeBook || activeBook.format !== "pdf") return;
    const currentPage = parsePdfPageFromLocation(activeBook.lastLocation);
    const totalPages = Math.max(1, pdfChapters.length);
    const pct = Math.min(100, Math.round((currentPage / totalPages) * 100));

    if (pdfTextViewActive) {
      setPdfTextViewActive(false);
      setPdfJumpPage(undefined);
      await handleProgressChange(pct, `page:${currentPage}`);
      return;
    }

    const cached = pdfTextCache[activeBook.id];
    if (cached && cached.length > 0) {
      setPdfChapters(cached);
      setPdfTextViewActive(true);
      await handleProgressChange(pct, `pdf-text:${currentPage}`);
      return;
    }

    setPdfConvertingText(true);
    setStatusMessage("正在將整份 PDF 轉換為可選取文字閱讀模式...");
    try {
      const result = await convertPdfToTextChapters(apiUrl(`/api/books/${activeBook.id}/file`));
      if (result.needsApiKey) {
        setStatusMessage(
          "此 PDF 為掃描圖片版，請先至「設定」頁填寫 BYOK API Key 後再執行整份轉文字。",
        );
        return;
      }
      setPdfTextCache((prev) => ({ ...prev, [activeBook.id]: result.chapters }));
      setPdfChapters(result.chapters);
      setPdfTextViewActive(true);
      const nextTotal = Math.max(1, result.chapters.length);
      await handleProgressChange(
        Math.min(100, Math.round((currentPage / nextTotal) * 100)),
        `pdf-text:${currentPage}`,
      );
      setStatusMessage(`已將 ${result.chapters.length} 頁轉換為純文字閱讀模式，可直接反白選字劃線`);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : "PDF 轉文字失敗");
    } finally {
      setPdfConvertingText(false);
    }
  };

  const handlePdfLoaded = useCallback(
    (info: { numPages: number; chapters: BookChapterContent[]; hasTextLayer: boolean }) => {
      setPdfChapters(info.chapters);
    },
    [],
  );

  const handleOcrAnnotation = async (annotationId: string) => {
    setStatusMessage("正在辨識截圖文字 (AI OCR)...");
    const res = await fetch(apiUrl("/api/ai/ocr"), {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ annotationId }),
    });
    if (res.status === 422) {
      setStatusMessage("尚未設定 BYOK API Key，請先至「設定」頁儲存金鑰後再使用 AI OCR。");
      return;
    }
    if (res.ok) {
      const data = (await res.json()) as { text: string };
      setAnnotations((prev) =>
        prev.map((a) => (a.id === annotationId ? { ...a, noteMarkdown: data.text } : a)),
      );
      setStatusMessage("已完成圖片文字辨識並寫入筆記");
    } else {
      setStatusMessage(`圖片文字辨識失敗 (${res.status})`);
    }
  };

  const handleProgressChange = useCallback(
    async (progressPercent: number, lastLocation: string) => {
      if (!selectedBookId) return;
      const res = await fetch(apiUrl(`/api/books/${selectedBookId}/progress`), {
        method: "PUT",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ progressPercent, lastLocation }),
      });
      if (res.ok) {
        const updated = (await res.json()) as Book;
        setBooks((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
      }
    },
    [selectedBookId],
  );

  const handleAskAi = async (
    mode: "explain" | "translate" | "ask",
    selection: string,
    question?: string,
    context?: { chapterTitle: string; location: string },
  ) => {
    setAiBusy(true);
    setAiResponseText("AI 思考中...");
    setAiLastContext({
      textQuote: selection,
      chapterTitle: context?.chapterTitle ?? activeChapterObj?.title ?? "閱讀筆記",
      location:
        context?.location ?? (activeChapterObj ? `chapter:${activeChapterObj.id}` : "ai:assist"),
    });
    try {
      const res = await fetch(apiUrl("/api/ai/assist"), {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          mode,
          selection,
          question,
          bookTitle: activeBook?.title,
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
  };

  const handleSummarize = async (scope: "chapter" | "book") => {
    const currentChapters =
      activeBook?.format === "pdf"
        ? pdfTextViewActive && pdfTextCache[activeBook.id]
          ? pdfTextCache[activeBook.id]!
          : pdfChapters
        : activeBook?.format === "epub"
          ? (epubChapters ?? [])
          : DEMO_CHAPTERS;

    const content =
      scope === "chapter"
        ? (activeChapterObj?.text ?? currentChapters[0]?.text ?? "")
        : currentChapters
            .map((c) => `# ${c.title}\n${c.text}`)
            .join("\n\n")
            .trim();

    if (!content.trim()) {
      setStatusMessage("目前章節尚無可摘要文字（掃描版 PDF 請先點擊「整份轉文字」）。");
      return;
    }

    setAiBusy(true);
    setAiLastContext(null);
    setAiResponseText(
      scope === "chapter" ? "正在生成本章摘要..." : "正在執行全書摘要 (Map-Reduce)...",
    );
    try {
      const res = await fetch(apiUrl("/api/ai/summarize"), {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          scope,
          title:
            scope === "chapter"
              ? (activeChapterObj?.title ?? activeBook?.title ?? "Chapter")
              : (activeBook?.title ?? "Book"),
          content,
        }),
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
  };

  const handleSynthesizeAtomicCards = async () => {
    const highlights = annotations
      .filter((a) => Boolean(a.textQuote || a.noteMarkdown))
      .map((a) => ({
        quote: a.textQuote ?? a.noteMarkdown ?? "",
        note: a.noteMarkdown ?? undefined,
        chapter: a.chapterTitle ?? undefined,
      }));

    if (highlights.length === 0) {
      const fallbackQuote = activeChapterObj?.text?.slice(0, 280) ?? DEMO_CHAPTERS[0]!.text;
      highlights.push({
        quote: fallbackQuote,
        note: undefined,
        chapter: activeChapterObj?.title ?? DEMO_CHAPTERS[0]!.title,
      });
    }

    setAiBusy(true);
    setStatusMessage("正在由 AI 拆解原子卡片草稿...");
    try {
      const res = await fetch(apiUrl("/api/ai/synthesize"), {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          mode: "atomic_cards",
          bookTitle: activeBook?.title ?? "Siftleaf Demo Book",
          area: activeBook?.area ?? undefined,
          highlights,
        }),
      });
      if (res.status === 422) {
        setStatusMessage("尚未設定 BYOK API Key，請先前往「設定」頁儲存金鑰。");
        return;
      }
      if (!res.ok) {
        setStatusMessage(`AI 原子卡片拆解失敗 (${res.status})`);
        return;
      }
      const data = (await res.json()) as { cards?: AtomicCardDraft[] };
      const cards = data.cards ?? [];
      setAtomicCards(cards);
      setStatusMessage(`已生成 ${cards.length} 張原子卡片，可於 Obsidian 匯出預覽查看`);
    } finally {
      setAiBusy(false);
    }
  };

  const handleSaveAiResponseToNote = async () => {
    if (!aiResponseText) return;
    const textQuote = aiLastContext?.textQuote ?? "AI 閱讀洞察";
    const chapterTitle = aiLastContext?.chapterTitle ?? activeChapterObj?.title ?? "AI 筆記";
    const location =
      aiLastContext?.location ?? (activeChapterObj ? `chapter:${activeChapterObj.id}` : "ai:note");

    if (!selectedBookId) {
      setAnnotations((prev) => [
        ...prev,
        {
          id: `demo-${Date.now()}`,
          bookId: "demo",
          type: "highlight",
          colorKey: "purple",
          chapterTitle,
          location,
          textQuote,
          noteMarkdown: aiResponseText,
          imageStorageKey: null,
        },
      ]);
      setStatusMessage("已將 AI 回覆存入筆記");
      return;
    }

    const res = await fetch(apiUrl(`/api/books/${selectedBookId}/annotations`), {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        colorKey: "purple",
        chapterTitle,
        location,
        textQuote,
        noteMarkdown: aiResponseText,
      }),
    });
    if (res.ok) {
      const created = (await res.json()) as AnnotationDto;
      setAnnotations((prev) => [...prev, created]);
      setStatusMessage("已將 AI 回覆存入筆記");
    }
  };

  const handleSwitchTab = async (tab: ActiveTab) => {
    if (activeTab === "reader" && selectedBookId && tab !== "reader") {
      await flushReadingSession(selectedBookId);
    }
    setActiveTab(tab);
    if (tab === "stats") {
      const res = await fetch(apiUrl("/api/stats"), { credentials: "include" });
      if (res.ok) {
        setStats((await res.json()) as ReadingStats);
      }
    }
  };

  const handleCreateHighlight = async (payload: {
    colorKey: HighlightColorKey;
    textQuote: string;
    chapterTitle: string;
    location: string;
  }) => {
    if (!selectedBookId) {
      setAnnotations((prev) => [
        ...prev,
        {
          id: `demo-${Date.now()}`,
          bookId: "demo",
          type: "highlight",
          colorKey: payload.colorKey,
          chapterTitle: payload.chapterTitle,
          location: payload.location,
          textQuote: payload.textQuote,
          noteMarkdown: null,
          imageStorageKey: null,
        },
      ]);
      setStatusMessage(`已劃線（${payload.textQuote.slice(0, 24)}）`);
      return;
    }
    const res = await fetch(apiUrl(`/api/books/${selectedBookId}/annotations`), {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        colorKey: payload.colorKey,
        chapterTitle: payload.chapterTitle,
        location: payload.location,
        textQuote: payload.textQuote,
        noteMarkdown: null,
      }),
    });
    if (res.ok) {
      const created = (await res.json()) as AnnotationDto;
      setAnnotations((prev) => [...prev, created]);
      setStatusMessage("已新增劃線筆記");
    }
  };

  const handleUpdateAnnotation = async (
    annotationId: string,
    patch: { colorKey: HighlightColorKey; noteMarkdown: string | null },
  ) => {
    if (annotationId.startsWith("demo-")) {
      setAnnotations((prev) => prev.map((a) => (a.id === annotationId ? { ...a, ...patch } : a)));
      setStatusMessage("已更新筆記");
      return;
    }
    const res = await fetch(apiUrl(`/api/annotations/${annotationId}`), {
      method: "PATCH",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      const updated = (await res.json()) as AnnotationDto;
      setAnnotations((prev) => prev.map((a) => (a.id === annotationId ? updated : a)));
      setStatusMessage("已更新筆記");
    }
  };

  const handleJumpToAnnotation = (location: string) => {
    const chMatch = location.match(/^chapter:(.+)$/);
    if (chMatch?.[1]) {
      setChapterJump((prev) => ({ id: chMatch[1]!, seq: (prev?.seq ?? 0) + 1 }));
      return;
    }
    const pageNum = parsePdfPageFromLocation(location);
    if (activeBook?.format === "pdf") {
      if (pdfTextViewActive) {
        setChapterJump((prev) => ({ id: `pdf-text-${pageNum}`, seq: (prev?.seq ?? 0) + 1 }));
      } else {
        setPdfJumpPage(pageNum);
      }
    }
  };

  const handleDeleteAnnotation = async (annotationId: string) => {
    if (annotationId.startsWith("demo-")) {
      setAnnotations((prev) => prev.filter((a) => a.id !== annotationId));
      setStatusMessage("已刪除劃線筆記");
      return;
    }
    const res = await fetch(apiUrl(`/api/annotations/${annotationId}`), {
      method: "DELETE",
      credentials: "include",
    });
    if (res.ok) {
      setAnnotations((prev) => prev.filter((a) => a.id !== annotationId));
      setStatusMessage("已刪除劃線筆記");
    }
  };

  const handleCapturePdfCrop = async (payload: { page: number; blob: Blob; cropRect: Rect2D }) => {
    if (!selectedBookId) return;
    const formData = new FormData();
    formData.append("file", payload.blob, `crop-p${payload.page}.png`);
    formData.append("page", String(payload.page));
    formData.append("colorKey", "blue");
    formData.append("chapterTitle", `Page ${payload.page}`);
    formData.append("cropRect", JSON.stringify(payload.cropRect));

    const res = await fetch(apiUrl(`/api/books/${selectedBookId}/annotations/crop`), {
      method: "POST",
      credentials: "include",
      body: formData,
    });
    if (res.ok) {
      const created = (await res.json()) as AnnotationDto;
      setAnnotations((prev) => [...prev, created]);
      setStatusMessage(`已擷取第 ${payload.page} 頁區域截圖`);
    }
  };

  const handleSaveSummary = async (payload: { area: string; summaryMarkdown: string }) => {
    if (!selectedBookId) return;
    const res = await fetch(apiUrl(`/api/books/${selectedBookId}`), {
      method: "PATCH",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const updated = (await res.json()) as Book;
      setBooks((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
      setStatusMessage("已儲存整書總結");
    }
  };

  const handleExport = async (payload: ExportRequestPayload) => {
    if (!selectedBookId) return;
    const res = await fetch(apiUrl(`/api/books/${selectedBookId}/export`), {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const fileSlug = slugifyFilename(activeBook?.title ?? "siftleaf-note");
      a.download =
        payload.mode === "atomic_card"
          ? `${fileSlug}-cards.zip`
          : res.headers.get("content-type")?.includes("zip")
            ? `${fileSlug}.zip`
            : `${fileSlug}.md`;
      a.click();
      URL.revokeObjectURL(url);
      setStatusMessage("已觸發 Obsidian 匯出下載");
    }
  };

  const handleSaveAiKey = async (payload: ByokSettingsSavePayload) => {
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
      setStatusMessage(`BYOK Key 已加密儲存（${data.maskedApiKey}）`);
    } else {
      setStatusMessage(`BYOK 設定儲存失敗 (${res.status})`);
    }
  };

  const handleTestAiConnection = async (): Promise<{ ok: boolean; message: string }> => {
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
  };

  const handleLogout = async () => {
    await fetch(apiUrl("/api/auth/logout"), { method: "POST", credentials: "include" });
    setUser(null);
  };

  const filteredAnnotations = useMemo(() => {
    if (noteColorFilter === "all") return annotations;
    return annotations.filter((a) => a.colorKey === noteColorFilter);
  }, [annotations, noteColorFilter]);

  if (!authChecked) {
    return (
      <main
        className="min-h-screen flex items-center justify-center text-sm"
        style={{ backgroundColor: "var(--bg-canvas)", color: "var(--text-secondary)" }}
      >
        載入 Siftleaf 中...
      </main>
    );
  }

  if (!user) {
    return <LoginView apiBaseUrl={API_BASE_URL} />;
  }

  const orderedPalette = [...preferences.highlightPalette].sort((a, b) => a.order - b.order);

  return (
    <div
      className="min-h-screen flex flex-col"
      style={{ backgroundColor: "var(--bg-canvas)", color: "var(--text-primary)" }}
    >
      <nav
        className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 px-6 py-3 border-b"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex items-center gap-2.5">
          <span style={{ color: "var(--accent-primary)" }}>
            <SiftleafLogo size={24} />
          </span>
          <h1 className="text-base font-semibold tracking-tight">Siftleaf</h1>
        </div>

        <div className="flex items-center gap-2">
          {(
            [
              ["library", "書庫"],
              ["reader", "閱讀器"],
              ["stats", "閱讀統計"],
              ["settings", "設定"],
            ] as const
          ).map(([tab, label]) => (
            <button
              key={tab}
              type="button"
              onClick={() => void handleSwitchTab(tab)}
              className="px-3 py-1 text-xs font-medium border cursor-pointer"
              style={{
                borderRadius: "var(--radius-sm)",
                borderColor: activeTab === tab ? "var(--accent-primary)" : "var(--border-subtle)",
                backgroundColor: activeTab === tab ? "var(--accent-subtle)" : "var(--bg-elevated)",
                color: activeTab === tab ? "var(--accent-primary)" : "var(--text-secondary)",
              }}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3 text-xs">
          <span style={{ color: "var(--text-secondary)" }}>{user.name}</span>
          <button
            type="button"
            onClick={handleLogout}
            className="px-2.5 py-1 border cursor-pointer"
            style={{ borderRadius: "var(--radius-sm)", borderColor: "var(--border-subtle)" }}
          >
            登出
          </button>
        </div>
      </nav>

      {statusMessage && (
        <div
          role="status"
          data-testid="status-toast"
          className="fixed top-14 right-4 z-50 px-4 py-2 text-xs border shadow-sm flex items-center gap-3"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--accent-primary)",
            color: "var(--accent-primary)",
            borderRadius: "var(--radius-md)",
          }}
        >
          <span>{statusMessage}</span>
          <button type="button" onClick={() => setStatusMessage(null)} className="cursor-pointer">
            關閉
          </button>
        </div>
      )}

      {activeTab === "library" && (
        <main className="max-w-4xl w-full mx-auto p-6 space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">我的書庫</h2>
            <button
              type="button"
              onClick={() => setShowUploadModal(true)}
              className="px-3.5 py-2 text-xs font-medium cursor-pointer"
              style={{
                backgroundColor: "var(--accent-primary)",
                color: "var(--accent-contrast)",
                borderRadius: "var(--radius-sm)",
              }}
            >
              + 上傳 EPUB / PDF
            </button>
          </div>

          <UploadBookModal
            isOpen={showUploadModal}
            onClose={() => setShowUploadModal(false)}
            onUpload={handleUploadBook}
            onOpenBook={(bookId) => void handleOpenBook(bookId)}
          />

          <LibraryView
            books={books}
            onOpenBook={handleOpenBook}
            onChangeStatus={handleChangeBookStatus}
            onDeleteBook={handleDeleteBook}
            onUploadClick={() => setShowUploadModal(true)}
          />
        </main>
      )}

      {activeTab === "reader" && (
        <ReaderShell
          title={activeBook?.title ?? "Siftleaf Demo Book"}
          format={activeBook?.format ?? "epub"}
          defaultReadingMode={preferences.readingMode}
          initialLocation={activeBook?.lastLocation ?? null}
          progressPercent={activeBook?.progressPercent}
          appearance={{
            theme: preferences.theme,
            fontFamily: preferences.fontFamily,
            fontSize: preferences.fontSize,
            lineHeight: preferences.lineHeight,
          }}
          onUpdateAppearance={(patch) => void handleUpdatePreferences(patch)}
          chapters={
            activeBook?.format === "pdf"
              ? pdfTextViewActive && pdfTextCache[activeBook.id]
                ? pdfTextCache[activeBook.id]!
                : pdfChapters
              : activeBook?.format === "epub"
                ? (epubChapters ?? [])
                : DEMO_CHAPTERS
          }
          palette={preferences.highlightPalette}
          highlights={annotations
            .filter((a) => Boolean(a.textQuote))
            .map((a) => ({
              id: a.id,
              colorKey: a.colorKey,
              textQuote: a.textQuote!,
            }))}
          pdfTextViewActive={pdfTextViewActive}
          pdfConvertingText={pdfConvertingText}
          onTogglePdfTextView={
            activeBook?.format === "pdf" ? () => void handleTogglePdfTextView() : undefined
          }
          onProgressChange={(pct, loc) => {
            if (activeBook?.format === "pdf" && pdfTextViewActive) {
              const pageNum = parsePdfPageFromLocation(loc);
              void handleProgressChange(pct, `pdf-text:${pageNum}`);
            } else {
              void handleProgressChange(pct, loc);
            }
          }}
          onSelectChapter={(chapterId) => {
            if (activeBook?.format === "pdf" && !pdfTextViewActive) {
              const pageNum = parsePdfPageFromLocation(chapterId);
              setPdfJumpPage(pageNum);
              const total = Math.max(1, pdfChapters.length);
              void handleProgressChange(Math.round((pageNum / total) * 100), `page:${pageNum}`);
            }
          }}
          onActiveChapterChange={setActiveChapterObj}
          jumpToChapter={chapterJump}
          onCreateHighlight={handleCreateHighlight}
          onAskAi={handleAskAi}
          renderCustomCanvas={
            activeBook?.format === "pdf" && !pdfTextViewActive
              ? ({ readingMode, cropMode, onExitCropMode, onTextSelection }) => {
                  const initialPage = parsePdfPageFromLocation(activeBook.lastLocation);
                  return (
                    <PdfReaderCanvas
                      fileUrl={apiUrl(`/api/books/${activeBook.id}/file`)}
                      readingMode={readingMode}
                      cropMode={cropMode}
                      initialPage={initialPage}
                      externalPage={pdfJumpPage}
                      onDocumentLoaded={handlePdfLoaded}
                      onPageChange={(page, total) =>
                        void handleProgressChange(
                          Math.round((page / Math.max(1, total)) * 100),
                          `page:${page}`,
                        )
                      }
                      onCaptureCrop={async (payload) => {
                        await handleCapturePdfCrop(payload);
                        onExitCropMode();
                      }}
                      onTextSelection={onTextSelection}
                    />
                  );
                }
              : undefined
          }
          rightPanel={
            <div className="space-y-4">
              {/* Semantic color filter chips (clarified: filter notes, not create) */}
              <div className="space-y-2" data-testid="notes-color-filter">
                <p className="text-xs font-semibold">依螢光筆篩選筆記</p>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setNoteColorFilter("all")}
                    className="px-2 py-1 text-xs border cursor-pointer"
                    style={{
                      borderRadius: "var(--radius-sm)",
                      borderColor:
                        noteColorFilter === "all"
                          ? "var(--accent-primary)"
                          : "var(--border-subtle)",
                      backgroundColor:
                        noteColorFilter === "all" ? "var(--accent-subtle)" : "var(--bg-elevated)",
                      color:
                        noteColorFilter === "all"
                          ? "var(--accent-primary)"
                          : "var(--text-secondary)",
                    }}
                  >
                    全部 ({annotations.length})
                  </button>
                  {orderedPalette.map((item) => {
                    const count = annotations.filter((a) => a.colorKey === item.key).length;
                    const active = noteColorFilter === item.key;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => setNoteColorFilter(item.key)}
                        className="inline-flex items-center gap-1.5 px-2 py-1 text-xs border cursor-pointer"
                        style={{
                          borderRadius: "var(--radius-sm)",
                          borderColor: active ? "var(--accent-primary)" : "var(--border-subtle)",
                          backgroundColor: active ? "var(--accent-subtle)" : "var(--bg-elevated)",
                          color: active ? "var(--accent-primary)" : "var(--text-secondary)",
                        }}
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full"
                          style={{ backgroundColor: `var(--hl-${item.key}-edge)` }}
                          aria-hidden="true"
                        />
                        {item.label} ({count})
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-semibold">
                  本書劃線與截圖（{filteredAnnotations.length}）
                </h3>
                {filteredAnnotations.length === 0 ? (
                  <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                    在閱讀畫布反白選取文字即可劃線，或在 PDF 模式按 S 框選截圖。
                  </p>
                ) : (
                  filteredAnnotations.map((ann) => (
                    <NoteItemCard
                      key={ann.id}
                      annotation={ann}
                      palette={preferences.highlightPalette}
                      onUpdate={(id, patch) => void handleUpdateAnnotation(id, patch)}
                      onDelete={(id) => void handleDeleteAnnotation(id)}
                      onJumpToLocation={handleJumpToAnnotation}
                      onOcrAnnotation={(id) => void handleOcrAnnotation(id)}
                    />
                  ))
                )}
              </div>

              <div
                className="p-3 border space-y-2"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                  borderRadius: "var(--radius-sm)",
                }}
              >
                <p className="text-xs font-semibold">AI 閱讀助手</p>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    disabled={aiBusy}
                    onClick={() => void handleSummarize("chapter")}
                    className="px-2 py-1 text-xs border cursor-pointer disabled:opacity-50"
                    style={{
                      borderRadius: "var(--radius-sm)",
                      borderColor: "var(--border-subtle)",
                      backgroundColor: "var(--bg-surface)",
                      color: "var(--text-primary)",
                    }}
                  >
                    本章摘要
                  </button>
                  <button
                    type="button"
                    disabled={aiBusy}
                    onClick={() => void handleSummarize("book")}
                    className="px-2 py-1 text-xs border cursor-pointer disabled:opacity-50"
                    style={{
                      borderRadius: "var(--radius-sm)",
                      borderColor: "var(--border-subtle)",
                      backgroundColor: "var(--bg-surface)",
                      color: "var(--text-primary)",
                    }}
                  >
                    全書摘要
                  </button>
                  <button
                    type="button"
                    disabled={aiBusy}
                    onClick={() => void handleSynthesizeAtomicCards()}
                    className="px-2 py-1 text-xs border cursor-pointer disabled:opacity-50"
                    style={{
                      borderRadius: "var(--radius-sm)",
                      borderColor: "var(--accent-primary)",
                      backgroundColor: "var(--accent-subtle)",
                      color: "var(--accent-primary)",
                    }}
                  >
                    AI 拆解原子卡片
                  </button>
                </div>

                {aiResponseText && (
                  <div
                    data-testid="ai-assistant-response"
                    className="p-2.5 border text-xs space-y-2"
                    style={{
                      backgroundColor: "var(--accent-subtle)",
                      borderColor: "var(--accent-primary)",
                      borderRadius: "var(--radius-sm)",
                    }}
                  >
                    <p className="whitespace-pre-wrap">{aiResponseText}</p>
                    {!aiBusy && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() => void handleSaveAiResponseToNote()}
                          className="px-2 py-0.5 text-xs border cursor-pointer"
                          style={{
                            borderRadius: "var(--radius-sm)",
                            borderColor: "var(--accent-primary)",
                            backgroundColor: "var(--bg-elevated)",
                            color: "var(--accent-primary)",
                          }}
                        >
                          存入筆記
                        </button>
                        {selectedBookId && (
                          <button
                            type="button"
                            onClick={() =>
                              void handleSaveSummary({
                                area: activeBook?.area ?? "Finance & Trading",
                                summaryMarkdown: aiResponseText,
                              })
                            }
                            className="px-2 py-0.5 text-xs border cursor-pointer"
                            style={{
                              borderRadius: "var(--radius-sm)",
                              borderColor: "var(--border-subtle)",
                              backgroundColor: "var(--bg-elevated)",
                              color: "var(--text-secondary)",
                            }}
                          >
                            填入整書總結
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <BookSummaryEditor
                initialArea={activeBook?.area ?? "Finance & Trading"}
                initialSummary={activeBook?.summaryMarkdown ?? ""}
                onSave={handleSaveSummary}
              />

              <button
                type="button"
                onClick={() => setShowExportModal(true)}
                className="w-full py-2 text-xs font-medium cursor-pointer"
                style={{
                  backgroundColor: "var(--accent-primary)",
                  color: "var(--accent-contrast)",
                  borderRadius: "var(--radius-sm)",
                }}
              >
                開啟 Obsidian 匯出預覽
              </button>
            </div>
          }
        />
      )}

      {showExportModal && (
        <ObsidianExportModal
          bookTitle={activeBook?.title ?? "Siftleaf Demo Book"}
          author={activeBook?.author ?? "Siftleaf"}
          area={activeBook?.area ?? "Reading"}
          tags={activeBook?.tags ?? []}
          progressPercent={activeBook?.progressPercent ?? 0}
          summaryMarkdown={activeBook?.summaryMarkdown ?? null}
          palette={preferences.highlightPalette}
          annotations={annotations.map((a) => ({
            id: a.id,
            type: a.type,
            colorKey: a.colorKey,
            chapterTitle: a.chapterTitle,
            textQuote: a.textQuote,
            noteMarkdown: a.noteMarkdown,
            imageRelativePath: null,
          }))}
          atomicCards={atomicCards}
          onExport={handleExport}
          onClose={() => setShowExportModal(false)}
        />
      )}

      {activeTab === "stats" && (
        <main className="max-w-4xl w-full mx-auto p-6">
          <StatsDashboard stats={stats} />
        </main>
      )}

      {activeTab === "settings" && (
        <main className="max-w-2xl w-full mx-auto p-6 space-y-6">
          <PreferencesPanel preferences={preferences} onUpdate={handleUpdatePreferences} />

          <ByokSettingsCard
            initialProvider={aiProvider}
            initialModel={aiModelInput}
            initialBaseUrl={aiBaseUrl}
            maskedApiKey={aiMaskedKey}
            onSave={handleSaveAiKey}
            onTestConnection={handleTestAiConnection}
          />
        </main>
      )}
    </div>
  );
}

export function App(props: AppProps = {}) {
  return (
    <AppearanceProvider>
      <Workbench {...props} />
    </AppearanceProvider>
  );
}
