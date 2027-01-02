import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  DEFAULT_USER_PREFERENCES,
  ReadingIdleTimer,
  slugifyFilename,
  type AiProviderType,
  type AiUsageStats,
  type Book,
  type BookChapterContent,
  type HighlightColorKey,
  type ReadingStats,
  type UpdatePreferencesInput,
  type User,
  type UserPreferences,
} from "@siftleaf/shared";
import { SiftleafLogo } from "./design-system/SiftleafLogo";
import { AppearanceProvider, useAppearance } from "./design-system/theme";
import { useAiAssistant } from "./features/ai/useAiAssistant";
import { BookSummaryEditor } from "./features/annotations/BookSummaryEditor";
import { GlobalNotesView, type GlobalNoteItem } from "./features/annotations/GlobalNotesView";
import { NoteItemCard } from "./features/annotations/NoteItemCard";
import { useAnnotations } from "./features/annotations/useAnnotations";
import { LoginView } from "./features/auth/LoginView";
import {
  ObsidianExportModal,
  type ExportRequestPayload,
} from "./features/export/ObsidianExportModal";
import { LibraryView } from "./features/library/LibraryView";
import { UploadBookModal } from "./features/library/UploadBookModal";
import { useBooks, type UploadBookPayload } from "./features/library/useBooks";
import { parseEpubToChapters, revokeEpubObjectUrls } from "./features/reader/epubParser";
import { convertPdfToTextChapters, PdfReaderCanvas } from "./features/reader/PdfReaderCanvas";
import { ReaderShell } from "./features/reader/ReaderShell";
import { ByokSettingsCard } from "./features/settings/ByokSettingsCard";
import {
  ExportTemplatesPanel,
  type CreateExportTemplateInput,
  type ExportTemplateItem,
  type UpdateExportTemplateInput,
} from "./features/settings/ExportTemplatesPanel";
import { PreferencesPanel } from "./features/settings/PreferencesPanel";
import { TaxonomySettingsPanel } from "./features/settings/TaxonomySettingsPanel";
import { StatsDashboard } from "./features/stats/StatsDashboard";
import { API_BASE_URL, apiUrl } from "./lib/api";
import { bookCache } from "./lib/bookCache";
import { useAppRoute, type AppTab } from "./lib/router";

const EMPTY_STATS: ReadingStats = {
  todaySeconds: 0,
  weekSeconds: 0,
  monthSeconds: 0,
  totalSeconds: 0,
  completedBooksCount: 0,
  totalBooksCount: 0,
};

function normalizePreferences(raw: Partial<UserPreferences>): UserPreferences {
  return {
    ...DEFAULT_USER_PREFERENCES,
    ...raw,
    highlightPalette: Array.isArray(raw.highlightPalette)
      ? raw.highlightPalette
      : DEFAULT_USER_PREFERENCES.highlightPalette,
    presetAreas: Array.isArray(raw.presetAreas) ? raw.presetAreas : [],
    presetTags: Array.isArray(raw.presetTags) ? raw.presetTags : [],
  };
}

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
  const { setTheme, setAccent, setFontFamily, setFontSize, setLineHeight, resetToSystemTheme } =
    useAppearance();
  const { route, navigate } = useAppRoute();
  const activeTab = route.tab;

  const [user, setUser] = useState<User | null>(initialUser ?? null);
  const [authChecked, setAuthChecked] = useState(skipInitialFetch || initialUser !== undefined);
  const [slowBoot, setSlowBoot] = useState(false);

  const [preferences, setPreferences] = useState<UserPreferences>(DEFAULT_USER_PREFERENCES);
  const [selectedBookId, setSelectedBookId] = useState<string | null>(route.bookId);
  const [epubChapters, setEpubChapters] = useState<BookChapterContent[] | null>(null);
  const [pdfChapters, setPdfChapters] = useState<BookChapterContent[]>([]);
  const [pdfTextCache, setPdfTextCache] = useState<Record<string, BookChapterContent[]>>({});
  const [pdfTextViewActive, setPdfTextViewActive] = useState(false);
  const [pdfConvertingText, setPdfConvertingText] = useState(false);
  const [pdfJumpPage, setPdfJumpPage] = useState<number | undefined>(undefined);
  const [chapterJump, setChapterJump] = useState<{
    id: string;
    annotationId?: string;
    seq: number;
  } | null>(null);
  const [noteColorFilter, setNoteColorFilter] = useState<HighlightColorKey | "all">("all");
  const [stats, setStats] = useState<ReadingStats>(EMPTY_STATS);
  const [aiUsage, setAiUsage] = useState<AiUsageStats | null>(null);
  const [globalNotes, setGlobalNotes] = useState<GlobalNoteItem[]>([]);
  const [exportTemplates, setExportTemplates] = useState<ExportTemplateItem[]>([]);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [pendingUploadFiles, setPendingUploadFiles] = useState<File[]>([]);
  const [showExportModal, setShowExportModal] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [activeChapterObj, setActiveChapterObj] = useState<BookChapterContent | null>(null);

  const sessionStartRef = useRef<number>(Date.now());
  const idleTimerRef = useRef<ReadingIdleTimer | null>(null);

  const {
    books,
    setBooks,
    uploadBook,
    changeBookStatus,
    updateBook,
    toggleStarBook,
    deleteBook,
    updateProgress,
    saveSummary,
  } = useBooks(setStatusMessage);

  const {
    annotations,
    setAnnotations,
    loadAnnotations,
    createHighlight,
    updateAnnotation,
    deleteAnnotation,
    capturePdfCrop,
  } = useAnnotations(setStatusMessage);

  const {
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
  } = useAiAssistant(setStatusMessage);

  // Sync selectedBookId when URL route changes (e.g. browser Back/Forward or direct /read/:bookId)
  useEffect(() => {
    if (route.tab === "reader" && route.bookId && route.bookId !== selectedBookId) {
      setSelectedBookId(route.bookId);
      if (!skipInitialFetch) {
        void loadAnnotations(route.bookId);
      }
    }
  }, [route.tab, route.bookId, selectedBookId, skipInitialFetch, loadAnnotations]);

  // Load cross-book global notes whenever entering /notes (direct URL, tab click, or popstate)
  useEffect(() => {
    if (skipInitialFetch || !user || route.tab !== "notes") return;
    let active = true;
    (async () => {
      const res = await fetch(apiUrl("/api/annotations"), { credentials: "include" });
      if (active && res.ok) {
        setGlobalNotes((await res.json()) as GlobalNoteItem[]);
      }
    })();
    return () => {
      active = false;
    };
  }, [skipInitialFetch, user, route.tab]);

  // Show Render cold-start friendly wake-up notice if initial auth check takes > 2s
  useEffect(() => {
    if (authChecked) {
      setSlowBoot(false);
      return;
    }
    const timer = window.setTimeout(() => setSlowBoot(true), 2000);
    return () => window.clearTimeout(timer);
  }, [authChecked]);

  // Auto-dismiss status toast after 3.5 seconds
  useEffect(() => {
    if (!statusMessage) return;
    const timer = window.setTimeout(() => setStatusMessage(null), 3500);
    return () => window.clearTimeout(timer);
  }, [statusMessage]);

  const initialRouteBookIdRef = useRef(route.bookId);

  const loadWorkspaceData = useCallback(async () => {
    const [prefsRes, booksRes, statsRes, aiUsageRes, aiRes, templatesRes] = await Promise.all([
      fetch(apiUrl("/api/preferences"), { credentials: "include" }),
      fetch(apiUrl("/api/books"), { credentials: "include" }),
      fetch(apiUrl("/api/stats"), { credentials: "include" }),
      fetch(apiUrl("/api/stats/ai-usage"), { credentials: "include" }),
      fetch(apiUrl("/api/ai/config"), { credentials: "include" }),
      fetch(apiUrl("/api/export-templates"), { credentials: "include" }),
    ]);

    if (prefsRes.ok) {
      const prefs = normalizePreferences((await prefsRes.json()) as Partial<UserPreferences>);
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
      const urlBookId = initialRouteBookIdRef.current;
      if (urlBookId && list.some((b) => b.id === urlBookId)) {
        setSelectedBookId(urlBookId);
        void loadAnnotations(urlBookId);
      } else if (list[0]) {
        setSelectedBookId((prev) => prev ?? list[0]!.id);
      }
    }
    if (statsRes.ok) {
      setStats((await statsRes.json()) as ReadingStats);
    }
    if (aiUsageRes.ok) {
      setAiUsage((await aiUsageRes.json()) as AiUsageStats);
    }
    if (aiRes.ok) {
      const cfg = (await aiRes.json()) as {
        provider?: AiProviderType;
        baseUrl?: string | null;
        maskedApiKey?: string;
        model?: string;
      };
      applyLoadedAiConfig(cfg);
    }
    if (templatesRes.ok) {
      setExportTemplates((await templatesRes.json()) as ExportTemplateItem[]);
    }
  }, [
    applyLoadedAiConfig,
    loadAnnotations,
    setAccent,
    setBooks,
    setFontFamily,
    setFontSize,
    setLineHeight,
    setTheme,
  ]);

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
  const activeBookId = activeBook?.id ?? null;
  const activeBookFormat = activeBook?.format ?? null;
  const activeBookFileSize = activeBook?.fileSizeBytes ?? 0;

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
    if (skipInitialFetch || activeTab !== "reader" || !selectedBookId) return;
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

  // Parse uploaded EPUB chapters (with local LRU cache) and revoke Blob URLs cleanly on switch/unmount
  useEffect(() => {
    if (
      skipInitialFetch ||
      activeTab !== "reader" ||
      !activeBookId ||
      activeBookFormat !== "epub"
    ) {
      setEpubChapters(null);
      return;
    }
    setEpubChapters(null);
    let cancelled = false;
    let loadedChapters: BookChapterContent[] | null = null;
    (async () => {
      try {
        let epubBuffer = await bookCache.get(activeBookId, activeBookFileSize);
        if (!epubBuffer) {
          const res = await fetch(apiUrl(`/api/books/${activeBookId}/file`), {
            credentials: "include",
          });
          if (!res.ok || cancelled) return;
          epubBuffer = await res.arrayBuffer();
          if (epubBuffer.byteLength > 0) {
            void bookCache.put(
              activeBookId,
              activeBookFileSize || epubBuffer.byteLength,
              epubBuffer,
            );
          }
        }
        if (cancelled) return;
        const parsed = await parseEpubToChapters(epubBuffer);
        if (cancelled) {
          revokeEpubObjectUrls(parsed);
          return;
        }
        if (parsed.length > 0) {
          loadedChapters = parsed;
          setEpubChapters(parsed);
        }
      } catch {
        if (!cancelled) setEpubChapters(null);
      }
    })();
    return () => {
      cancelled = true;
      revokeEpubObjectUrls(loadedChapters);
    };
  }, [activeTab, activeBookId, activeBookFormat, activeBookFileSize, skipInitialFetch]);

  const handleUploadBook = async (payload: UploadBookPayload) => {
    return uploadBook(payload);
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
      setPreferences(normalizePreferences((await res.json()) as Partial<UserPreferences>));
    }
  };

  const handleDeleteBook = async (bookId: string) => {
    const ok = await deleteBook(bookId);
    if (ok) {
      void bookCache.deleteByBookId(bookId);
      if (selectedBookId === bookId) {
        setSelectedBookId(null);
        setAnnotations([]);
      }
    }
  };

  const handleOpenBook = async (bookId: string) => {
    const target = books.find((b) => b.id === bookId) ?? null;
    if (bookId !== selectedBookId) {
      setEpubChapters(null);
    }
    setSelectedBookId(bookId);
    setPdfChapters([]);
    setPdfJumpPage(undefined);
    setNoteColorFilter("all");
    resetBookAiState();
    navigate({ tab: "reader", bookId });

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

  const handleProgressChange = useCallback(
    async (progressPercent: number, lastLocation: string) => {
      if (!selectedBookId) return;
      await updateProgress(selectedBookId, progressPercent, lastLocation);
    },
    [selectedBookId, updateProgress],
  );

  const handleSetBookProgress = useCallback(
    async (bookId: string, progressPercent: number, lastLocation: string) => {
      await updateProgress(bookId, progressPercent, lastLocation);
      setStatusMessage(progressPercent >= 100 ? "已標記為已讀完" : "已重設閱讀進度");
      if (!skipInitialFetch) {
        const statsRes = await fetch(apiUrl("/api/stats"), { credentials: "include" });
        if (statsRes.ok) {
          setStats((await statsRes.json()) as ReadingStats);
        }
      }
    },
    [skipInitialFetch, updateProgress],
  );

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
    const text = await ocrAnnotation(annotationId);
    if (text !== null) {
      setAnnotations((prev) =>
        prev.map((a) => (a.id === annotationId ? { ...a, noteMarkdown: text } : a)),
      );
    }
  };

  useEffect(() => {
    if (!statusMessage) return;
    const timerId = window.setTimeout(() => setStatusMessage(null), 2500);
    return () => window.clearTimeout(timerId);
  }, [statusMessage]);

  const handleSwitchTab = async (tab: AppTab) => {
    if (activeTab === "reader" && selectedBookId && tab !== "reader") {
      await flushReadingSession(selectedBookId);
    }
    if (tab === "reader" && !selectedBookId && books.length > 0) {
      const sorted = [...books].sort((a, b) => {
        const starDiff = Number(Boolean(b.isStarred)) - Number(Boolean(a.isStarred));
        if (starDiff !== 0) return starDiff;
        const tA = Date.parse(a.lastReadAt ?? a.createdAt) || 0;
        const tB = Date.parse(b.lastReadAt ?? b.createdAt) || 0;
        return tB - tA;
      });
      if (sorted[0]) {
        await handleOpenBook(sorted[0].id);
        return;
      }
    }
    navigate({ tab, bookId: tab === "reader" ? selectedBookId : null });
    if (tab === "notes" && !skipInitialFetch) {
      const notesRes = await fetch(apiUrl("/api/annotations"), { credentials: "include" });
      if (notesRes.ok) setGlobalNotes((await notesRes.json()) as GlobalNoteItem[]);
    }
    if (tab === "stats" && !skipInitialFetch) {
      const [statsRes, usageRes] = await Promise.all([
        fetch(apiUrl("/api/stats"), { credentials: "include" }),
        fetch(apiUrl("/api/stats/ai-usage"), { credentials: "include" }),
      ]);
      if (statsRes.ok) setStats((await statsRes.json()) as ReadingStats);
      if (usageRes.ok) setAiUsage((await usageRes.json()) as AiUsageStats);
    }
  };

  const handleCreateTemplate = async (input: CreateExportTemplateInput) => {
    const res = await fetch(apiUrl("/api/export-templates"), {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    });
    if (res.ok) {
      const created = (await res.json()) as ExportTemplateItem;
      setExportTemplates((prev) => [...prev, created]);
      setStatusMessage(`已新增匯出範本：${created.name}`);
    } else {
      setStatusMessage(`新增匯出範本失敗 (${res.status})`);
    }
  };

  const handleUpdateTemplate = async (id: string, patch: UpdateExportTemplateInput) => {
    const res = await fetch(apiUrl(`/api/export-templates/${id}`), {
      method: "PATCH",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      const updated = (await res.json()) as ExportTemplateItem;
      setExportTemplates((prev) => prev.map((t) => (t.id === id ? updated : t)));
      setStatusMessage(`已更新匯出範本：${updated.name}`);
    } else {
      setStatusMessage(`更新匯出範本失敗 (${res.status})`);
    }
  };

  const handleDeleteTemplate = async (id: string) => {
    const res = await fetch(apiUrl(`/api/export-templates/${id}`), {
      method: "DELETE",
      credentials: "include",
    });
    if (res.ok) {
      setExportTemplates((prev) => prev.filter((t) => t.id !== id));
      setStatusMessage("已刪除匯出範本");
    } else {
      setStatusMessage(`刪除匯出範本失敗 (${res.status})`);
    }
  };

  const handleJumpToAnnotation = (location: string, annotationId?: string) => {
    const chMatch = location.match(/^chapter:([^@]+)/);
    if (chMatch?.[1]) {
      setChapterJump((prev) => ({
        id: chMatch[1]!,
        ...(annotationId ? { annotationId } : {}),
        seq: (prev?.seq ?? 0) + 1,
      }));
      return;
    }
    const pageNum = parsePdfPageFromLocation(location);
    if (activeBook?.format === "pdf") {
      if (pdfTextViewActive) {
        setChapterJump((prev) => ({
          id: `pdf-text-${pageNum}`,
          ...(annotationId ? { annotationId } : {}),
          seq: (prev?.seq ?? 0) + 1,
        }));
      } else {
        setPdfJumpPage(pageNum);
      }
    }
  };

  const handleJumpFromGlobalNote = async (bookId: string, location: string) => {
    await handleOpenBook(bookId);
    const chMatch = location.match(/^chapter:([^@]+)/);
    if (chMatch?.[1]) {
      setChapterJump((prev) => ({ id: chMatch[1]!, seq: (prev?.seq ?? 0) + 1 }));
      return;
    }
    const pageNum = parsePdfPageFromLocation(location);
    setPdfJumpPage(pageNum);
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

  const handleLogout = async () => {
    await fetch(apiUrl("/api/auth/logout"), { method: "POST", credentials: "include" });
    setUser(null);
    resetToSystemTheme();
    navigate({ tab: "library", bookId: null }, { replace: true });
  };

  const filteredAnnotations = useMemo(() => {
    if (noteColorFilter === "all") return annotations;
    return annotations.filter((a) => a.colorKey === noteColorFilter);
  }, [annotations, noteColorFilter]);

  const currentChapters =
    activeBook?.format === "pdf"
      ? pdfTextViewActive && pdfTextCache[activeBook.id]
        ? pdfTextCache[activeBook.id]!
        : pdfChapters
      : activeBook?.format === "epub"
        ? (epubChapters ?? [])
        : [];

  if (!authChecked) {
    return (
      <main
        className="min-h-screen flex flex-col items-center justify-center gap-2 text-sm px-4 text-center"
        style={{ backgroundColor: "var(--bg-canvas)", color: "var(--text-secondary)" }}
      >
        <p>載入 Siftleaf 中...</p>
        {slowBoot && (
          <p className="text-xs" style={{ color: "var(--text-muted)" }}>
            雲端伺服器喚醒中，約需 15–30 秒，請稍候...
          </p>
        )}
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
              ["notes", "筆記庫"],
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
            onClick={() => void handleLogout()}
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
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 pointer-events-none px-4 py-2 text-xs border shadow-md flex items-center gap-3"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: /失敗|錯誤/.test(statusMessage)
              ? "var(--status-danger)"
              : "var(--accent-primary)",
            color: /失敗|錯誤/.test(statusMessage)
              ? "var(--status-danger)"
              : "var(--accent-primary)",
            borderRadius: "var(--radius-md)",
          }}
        >
          <span>{statusMessage}</span>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="pointer-events-auto cursor-pointer"
          >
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

          <LibraryView
            books={books}
            onOpenBook={(bookId) => void handleOpenBook(bookId)}
            onChangeStatus={(bookId, status) => void changeBookStatus(bookId, status)}
            onEditBook={(bookId, patch) => void updateBook(bookId, patch)}
            onToggleStar={(bookId, starred) => void toggleStarBook(bookId, starred)}
            onSetBookProgress={(bookId, pct, loc) => void handleSetBookProgress(bookId, pct, loc)}
            onDeleteBook={(bookId) => void handleDeleteBook(bookId)}
            onUploadClick={() => setShowUploadModal(true)}
            onDropFiles={
              showUploadModal
                ? undefined
                : (files) => {
                    setPendingUploadFiles(files);
                    setShowUploadModal(true);
                  }
            }
            presetAreas={preferences.presetAreas}
            presetTags={preferences.presetTags}
          />
        </main>
      )}

      <UploadBookModal
        isOpen={showUploadModal}
        onClose={() => setShowUploadModal(false)}
        onUpload={handleUploadBook}
        onOpenBook={(bookId) => void handleOpenBook(bookId)}
        presetAreas={preferences.presetAreas}
        presetTags={preferences.presetTags}
        existingBooks={books}
        initialFiles={pendingUploadFiles}
        onConsumeInitialFiles={() => setPendingUploadFiles([])}
      />

      {activeTab === "reader" && !activeBook && (
        <main
          data-testid="reader-empty-state"
          className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-4"
        >
          <p className="text-base font-semibold">尚未選擇閱讀書籍</p>
          <p className="text-xs max-w-sm" style={{ color: "var(--text-secondary)" }}>
            請從書庫選擇一本 EPUB 或 PDF，或直接上傳新書籍開始閱讀與筆記。
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => void handleSwitchTab("library")}
              className="px-3.5 py-2 text-xs font-medium border cursor-pointer"
              style={{
                borderRadius: "var(--radius-sm)",
                borderColor: "var(--border-strong)",
                backgroundColor: "var(--bg-surface)",
                color: "var(--text-primary)",
              }}
            >
              前往書庫
            </button>
            <button
              type="button"
              onClick={() => {
                void handleSwitchTab("library");
                setShowUploadModal(true);
              }}
              className="px-3.5 py-2 text-xs font-medium cursor-pointer"
              style={{
                borderRadius: "var(--radius-sm)",
                backgroundColor: "var(--accent-primary)",
                color: "var(--accent-contrast)",
              }}
            >
              + 上傳 EPUB / PDF
            </button>
          </div>
        </main>
      )}

      {activeTab === "reader" && activeBook && (
        <ReaderShell
          key={activeBook.id}
          title={activeBook.title}
          format={activeBook.format}
          defaultReadingMode={preferences.readingMode}
          initialLocation={activeBook?.lastLocation ?? null}
          progressPercent={activeBook?.progressPercent}
          appearance={{
            theme: preferences.theme,
            accentColor: preferences.accentColor,
            fontFamily: preferences.fontFamily,
            fontSize: preferences.fontSize,
            lineHeight: preferences.lineHeight,
          }}
          onUpdateAppearance={(patch) => void handleUpdatePreferences(patch)}
          chapters={currentChapters}
          palette={preferences.highlightPalette}
          highlights={annotations
            .filter((a) => Boolean(a.textQuote))
            .map((a) => ({
              id: a.id,
              colorKey: a.colorKey,
              textQuote: a.textQuote!,
              textPrefix: a.textPrefix ?? null,
              textSuffix: a.textSuffix ?? null,
              noteMarkdown: a.noteMarkdown,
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
          onCreateHighlight={(payload) => void createHighlight(selectedBookId, payload)}
          onUpdateHighlight={(id, patch) => void updateAnnotation(id, patch)}
          onDeleteHighlight={(id) => void deleteAnnotation(id)}
          onAskAi={(mode, selection, question, context) =>
            void askAi({
              mode,
              selection,
              question,
              bookTitle: activeBook?.title,
              context,
              fallbackChapter: activeChapterObj,
            })
          }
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
                        await capturePdfCrop(selectedBookId, payload);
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
                      onUpdate={(id, patch) => void updateAnnotation(id, patch)}
                      onDelete={(id) => void deleteAnnotation(id)}
                      onJumpToLocation={(loc, annId) => handleJumpToAnnotation(loc, annId)}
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
                    onClick={() =>
                      void summarize({
                        scope: "chapter",
                        title: activeChapterObj?.title ?? activeBook?.title ?? "Chapter",
                        content: activeChapterObj?.text ?? currentChapters[0]?.text ?? "",
                      })
                    }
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
                    onClick={() =>
                      void summarize({
                        scope: "book",
                        title: activeBook?.title ?? "Book",
                        content: currentChapters
                          .map((c) => `# ${c.title}\n${c.text}`)
                          .join("\n\n")
                          .trim(),
                      })
                    }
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
                    onClick={() =>
                      void synthesizeAtomicCards({
                        bookTitle: activeBook?.title ?? "Reading Notes",
                        area: activeBook?.area ?? null,
                        annotations,
                        fallbackChapter: activeChapterObj,
                        fallbackDemoChapter: currentChapters[0] ?? {
                          id: "ch1",
                          title: activeBook?.title ?? "Notes",
                          text: "",
                        },
                      })
                    }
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
                          onClick={() =>
                            void createHighlight(selectedBookId, {
                              colorKey: "purple",
                              textQuote: aiLastContext?.textQuote ?? "AI 閱讀洞察",
                              chapterTitle:
                                aiLastContext?.chapterTitle ?? activeChapterObj?.title ?? "AI 筆記",
                              location:
                                aiLastContext?.location ??
                                (activeChapterObj ? `chapter:${activeChapterObj.id}` : "ai:note"),
                              noteMarkdown: aiResponseText,
                            })
                          }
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
                              void saveSummary(selectedBookId, {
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
                onSave={(payload) => {
                  if (selectedBookId) void saveSummary(selectedBookId, payload);
                }}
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
          templates={exportTemplates}
          onExport={handleExport}
          onClose={() => setShowExportModal(false)}
        />
      )}

      {activeTab === "notes" && (
        <main className="max-w-4xl w-full mx-auto p-6">
          <GlobalNotesView
            notes={globalNotes}
            palette={preferences.highlightPalette}
            onJumpToNote={(bookId, location) => void handleJumpFromGlobalNote(bookId, location)}
          />
        </main>
      )}

      {activeTab === "stats" && (
        <main className="max-w-4xl w-full mx-auto p-6">
          <StatsDashboard stats={stats} aiUsage={aiUsage} />
        </main>
      )}

      {activeTab === "settings" && (
        <main className="max-w-2xl w-full mx-auto p-6 space-y-6">
          <PreferencesPanel preferences={preferences} onUpdate={handleUpdatePreferences} />

          <TaxonomySettingsPanel
            presetAreas={preferences.presetAreas}
            presetTags={preferences.presetTags}
            onUpdate={handleUpdatePreferences}
          />

          <ByokSettingsCard
            initialProvider={aiProvider}
            initialModel={aiModelInput}
            initialBaseUrl={aiBaseUrl}
            maskedApiKey={aiMaskedKey}
            onSave={saveAiKey}
            onTestConnection={testAiConnection}
          />

          <ExportTemplatesPanel
            templates={exportTemplates}
            onCreate={handleCreateTemplate}
            onUpdate={handleUpdateTemplate}
            onDelete={handleDeleteTemplate}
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
