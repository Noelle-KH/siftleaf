import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  computeWeightedBookProgress,
  DEFAULT_HIGHLIGHT_PALETTE,
  estimateReadingMinutes,
  projectHighlightsOntoRuns,
  searchBookChapters,
  type AccentMode,
  type BookChapterContent,
  type BookFormat,
  type FontFamily,
  type HighlightColorDefinition,
  type HighlightColorKey,
  type InlineTextRun,
  type ReadingMode,
  type ThemeMode,
  type UpdatePreferencesInput,
} from "@siftleaf/shared";
import { HighlightToolbar } from "../annotations/HighlightToolbar";
import {
  DEFAULT_TYPOGRAPHY,
  ReaderAppearancePopover,
  type LocalTypographySettings,
} from "./ReaderAppearancePopover";
import { ReaderFootnotePopover } from "./ReaderFootnotePopover";
import { ReaderMarkPopover } from "./ReaderMarkPopover";
import { ReaderShortcutsModal } from "./ReaderShortcutsModal";
import { useReaderShortcuts } from "./useReaderShortcuts";

const TYPOGRAPHY_STORAGE_KEY = "siftleaf:reader-typography";

function loadLocalTypography(): LocalTypographySettings {
  if (typeof window === "undefined") return DEFAULT_TYPOGRAPHY;
  try {
    const raw = window.localStorage?.getItem(TYPOGRAPHY_STORAGE_KEY);
    if (!raw) return DEFAULT_TYPOGRAPHY;
    return { ...DEFAULT_TYPOGRAPHY, ...(JSON.parse(raw) as Partial<LocalTypographySettings>) };
  } catch {
    return DEFAULT_TYPOGRAPHY;
  }
}

export interface ReaderAppearanceState {
  theme: ThemeMode;
  accentColor?: AccentMode;
  fontFamily: FontFamily;
  fontSize: number;
  lineHeight: number;
}

export interface ReaderHighlightMark {
  id: string;
  colorKey: HighlightColorKey;
  textQuote: string;
  textPrefix?: string | null;
  textSuffix?: string | null;
  noteMarkdown?: string | null;
}

export interface ReaderShellProps {
  title: string;
  format: BookFormat;
  defaultReadingMode?: ReadingMode;
  initialLocation?: string | null;
  progressPercent?: number;
  appearance?: ReaderAppearanceState;
  onUpdateAppearance?: (patch: UpdatePreferencesInput) => void;
  chapters: readonly BookChapterContent[];
  palette?: readonly HighlightColorDefinition[];
  highlights?: readonly ReaderHighlightMark[];
  pdfTextViewActive?: boolean;
  pdfConvertingText?: boolean;
  onTogglePdfTextView?: () => void;
  onProgressChange?: (progressPercent: number, lastLocation: string) => void;
  onSelectChapter?: (chapterId: string) => void;
  onActiveChapterChange?: (chapter: BookChapterContent | null) => void;
  jumpToChapter?: { id: string; annotationId?: string; seq: number } | null;
  onCreateHighlight?: (payload: {
    colorKey: HighlightColorKey;
    textQuote: string;
    textPrefix?: string;
    textSuffix?: string;
    chapterTitle: string;
    location: string;
  }) => void;
  onUpdateHighlight?: (
    id: string,
    patch: { colorKey?: HighlightColorKey; noteMarkdown?: string | null },
  ) => void;
  onDeleteHighlight?: (id: string) => void;
  onAskAi?: (
    mode: "explain" | "translate" | "ask",
    text: string,
    question?: string,
    context?: { chapterTitle: string; location: string },
  ) => void;
  renderCustomCanvas?: (ctx: {
    readingMode: ReadingMode;
    cropMode: boolean;
    onExitCropMode: () => void;
    onTextSelection: (payload: {
      pageNumber: number;
      text: string;
      top: number;
      left: number;
    }) => void;
  }) => ReactNode;
  rightPanel?: ReactNode;
}

function renderRunsWithHighlights(
  runs: readonly InlineTextRun[],
  highlights: readonly ReaderHighlightMark[],
  onMarkClick?: (mark: ReaderHighlightMark, rect: DOMRect) => void,
  footnotes?: Record<string, string>,
  onFootnoteClick?: (id: string, text: string, rect: DOMRect, targetChapterId?: string) => void,
  focusedAnnotationId?: string | null,
  footnoteTargets?: Record<string, string>,
): ReactNode {
  const projected = projectHighlightsOntoRuns(
    runs,
    highlights.map((hl) => ({
      id: hl,
      quote: hl.textQuote,
      prefix: hl.textPrefix ?? null,
      suffix: hl.textSuffix ?? null,
    })),
  );

  return projected.map((run, idx) => {
    if (run.footnoteId && footnotes?.[run.footnoteId]) {
      const fnId = run.footnoteId;
      const fnText = footnotes[fnId]!;
      const targetChapterId = run.footnoteChapterId ?? footnoteTargets?.[fnId];
      return (
        <button
          key={idx}
          type="button"
          data-testid={`footnote-ref-${fnId}`}
          aria-label={`註腳 ${run.text}`}
          onClick={(e) => {
            e.stopPropagation();
            onFootnoteClick?.(
              fnId,
              fnText,
              e.currentTarget.getBoundingClientRect(),
              targetChapterId,
            );
          }}
          className="inline-flex items-center px-1 mx-0.5 text-[0.72em] font-medium align-super border cursor-pointer"
          style={{
            borderRadius: "var(--radius-sm)",
            borderColor: "var(--accent-primary)",
            backgroundColor: "var(--accent-subtle)",
            color: "var(--accent-primary)",
          }}
        >
          {run.text}
        </button>
      );
    }

    let content: ReactNode = run.text;
    if (run.code) {
      content = (
        <code
          className="px-1 py-0.5 text-[0.9em]"
          style={{
            backgroundColor: "var(--bg-subtle)",
            borderRadius: "var(--radius-sm)",
            fontFamily: "var(--font-mono)",
          }}
        >
          {content}
        </code>
      );
    }
    if (run.italic) {
      content = <em>{content}</em>;
    }
    if (run.bold) {
      content = <strong>{content}</strong>;
    }
    if (run.sup) {
      content = <sup className="text-[0.72em] align-super">{content}</sup>;
    }
    if (run.highlightId) {
      const mark = run.highlightId;
      const isFocused = focusedAnnotationId === mark.id;
      return (
        <mark
          key={idx}
          data-annotation-id={mark.id}
          data-focused-annotation={isFocused ? "true" : undefined}
          onClick={(e) => {
            if (!onMarkClick) return;
            e.stopPropagation();
            onMarkClick(mark, e.currentTarget.getBoundingClientRect());
          }}
          style={{
            backgroundColor: `var(--hl-${mark.colorKey}-bg)`,
            color: "inherit",
            borderRadius: "2px",
            padding: "0 2px",
            cursor: onMarkClick ? "pointer" : undefined,
            ...(isFocused
              ? { outline: "2px solid var(--accent-primary)", outlineOffset: "2px" }
              : {}),
          }}
        >
          {content}
        </mark>
      );
    }
    return <span key={idx}>{content}</span>;
  });
}

function renderHighlightedText(
  text: string,
  highlights: readonly ReaderHighlightMark[],
  onMarkClick?: (mark: ReaderHighlightMark, rect: DOMRect) => void,
  focusedAnnotationId?: string | null,
): ReactNode {
  if (highlights.length === 0) return text;
  return renderRunsWithHighlights(
    [{ text }],
    highlights,
    onMarkClick,
    undefined,
    undefined,
    focusedAnnotationId,
  );
}

function extractSelectionContext(range: Range): { textPrefix?: string; textSuffix?: string } {
  try {
    const startNode = range.startContainer;
    const baseEl =
      startNode.nodeType === Node.ELEMENT_NODE ? (startNode as Element) : startNode.parentElement;
    const blockEl = baseEl?.closest("p, blockquote, li, h1, h2, h3, article");
    if (!blockEl) return {};

    const preRange = document.createRange();
    preRange.selectNodeContents(blockEl);
    preRange.setEnd(range.startContainer, range.startOffset);
    const rawPrefix = preRange.toString().replace(/\s+/g, " ");
    const textPrefix = rawPrefix.slice(-32);

    const postRange = document.createRange();
    postRange.selectNodeContents(blockEl);
    postRange.setStart(range.endContainer, range.endOffset);
    const rawSuffix = postRange.toString().replace(/\s+/g, " ");
    const textSuffix = rawSuffix.slice(0, 32);

    return {
      ...(textPrefix ? { textPrefix } : {}),
      ...(textSuffix ? { textSuffix } : {}),
    };
  } catch {
    return {};
  }
}

function parseChapterLocation(
  location: string | null | undefined,
): { chapterId: string; scrollRatio: number } | null {
  if (!location) return null;
  const match = location.match(/^chapter:([^@]+?)(?:@([0-9]*\.?[0-9]+))?$/);
  if (!match?.[1]) return null;
  const rawRatio = match[2] ? Number(match[2]) : 0;
  const scrollRatio = Number.isFinite(rawRatio) ? Math.min(1, Math.max(0, rawRatio)) : 0;
  return { chapterId: match[1], scrollRatio };
}

const TOOLBAR_VIEWPORT_MARGIN = 12;
const DEFAULT_TOOLBAR_WIDTH = 320;
const DEFAULT_TOOLBAR_HEIGHT = 44;

function computeClampedToolbarPos(
  anchor: { left: number; right: number; top: number; bottom: number },
  toolbarWidth = DEFAULT_TOOLBAR_WIDTH,
  toolbarHeight = DEFAULT_TOOLBAR_HEIGHT,
): { top: number; left: number } {
  const vw = typeof window !== "undefined" ? window.innerWidth : 1024;
  const vh = typeof window !== "undefined" ? window.innerHeight : 768;
  const centerX = (anchor.left + anchor.right) / 2;
  const idealLeft = centerX - toolbarWidth / 2;
  const maxLeft = Math.max(TOOLBAR_VIEWPORT_MARGIN, vw - toolbarWidth - TOOLBAR_VIEWPORT_MARGIN);
  const left = Math.max(TOOLBAR_VIEWPORT_MARGIN, Math.min(maxLeft, Math.round(idealLeft)));

  const aboveTop = anchor.top - toolbarHeight - 8;
  const belowTop = anchor.bottom + 8;
  const rawTop = aboveTop >= 64 ? aboveTop : belowTop;
  const maxTop = Math.max(64, vh - toolbarHeight - TOOLBAR_VIEWPORT_MARGIN);
  const top = Math.max(64, Math.min(maxTop, Math.round(rawTop)));

  return { top, left };
}

export function ReaderShell({
  title,
  format,
  defaultReadingMode = "paginated",
  initialLocation = null,
  progressPercent,
  appearance,
  onUpdateAppearance,
  chapters,
  palette = DEFAULT_HIGHLIGHT_PALETTE,
  highlights = [],
  pdfTextViewActive = false,
  pdfConvertingText = false,
  onTogglePdfTextView,
  onProgressChange,
  onSelectChapter,
  onActiveChapterChange,
  jumpToChapter = null,
  onCreateHighlight,
  onUpdateHighlight,
  onDeleteHighlight,
  onAskAi,
  renderCustomCanvas,
  rightPanel,
}: ReaderShellProps) {
  // Focus Mode by default: both sidebars collapsed
  const [leftOpen, setLeftOpen] = useState(false);
  const [rightOpen, setRightOpen] = useState(false);
  const [cropMode, setCropMode] = useState(false);
  const [cheatsheetOpen, setCheatsheetOpen] = useState(false);
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const [readingMode, setReadingMode] = useState<ReadingMode>(defaultReadingMode);
  const [activeChapterIdx, setActiveChapterIdx] = useState(0);
  const [searchQuery, setSearchQuery] = useState("");
  const [floatingSelection, setFloatingSelection] = useState<{
    text: string;
    textPrefix?: string;
    textSuffix?: string;
    chapterTitle: string;
    location: string;
    anchor: { left: number; right: number; top: number; bottom: number };
    top: number;
    left: number;
  } | null>(null);
  const [activeMarkPopover, setActiveMarkPopover] = useState<{
    mark: ReaderHighlightMark;
    top: number;
    left: number;
    noteDraft: string;
  } | null>(null);
  const [activeFootnote, setActiveFootnote] = useState<{
    id: string;
    text: string;
    top: number;
    left: number;
    targetChapterId?: string;
  } | null>(null);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [focusedAnnotationId, setFocusedAnnotationId] = useState<string | null>(null);
  const [typography, setTypography] = useState<LocalTypographySettings>(loadLocalTypography);

  const updateTypography = useCallback((patch: Partial<LocalTypographySettings>) => {
    setTypography((prev) => {
      const next = { ...prev, ...patch };
      try {
        window.localStorage?.setItem(TYPOGRAPHY_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const floatingToolbarRef = useRef<HTMLDivElement | null>(null);
  const markPopoverRef = useRef<HTMLDivElement | null>(null);
  const footnotePopoverRef = useRef<HTMLDivElement | null>(null);
  const focusTimerRef = useRef<number | null>(null);
  const mainScrollRef = useRef<HTMLElement | null>(null);
  const scrollThrottleRef = useRef<number | null>(null);
  const lastReportedLocationRef = useRef<string | null>(null);
  const restoredChaptersKeyRef = useRef<string | null>(null);
  const suppressScrollUntilRef = useRef<number>(0);
  const pendingScrollRestoreRef = useRef<{ chapterId: string; scrollRatio: number } | null>(null);
  const prevReadingModeRef = useRef<ReadingMode>(readingMode);

  useEffect(() => {
    setReadingMode(defaultReadingMode);
  }, [defaultReadingMode]);

  useEffect(() => {
    return () => {
      if (scrollThrottleRef.current !== null) {
        window.clearTimeout(scrollThrottleRef.current);
      }
    };
  }, []);

  // Suppress scroll progress reporting briefly when toggling between Original PDF and Text View
  useEffect(() => {
    suppressScrollUntilRef.current = Date.now() + 700;
  }, [pdfTextViewActive]);

  const scrollToChapterPosition = useCallback(
    (chapterId: string, scrollRatio: number, behavior: ScrollBehavior) => {
      suppressScrollUntilRef.current = Date.now() + 900;
      const el = document.getElementById(`chapter-${chapterId}`);
      const container = mainScrollRef.current;
      if (scrollRatio > 0 && container && el && el.offsetHeight > 0) {
        const targetTop = Math.max(0, el.offsetTop + scrollRatio * el.offsetHeight);
        if (typeof container.scrollTo === "function") {
          container.scrollTo({ top: targetTop, behavior });
        } else {
          container.scrollTop = targetTop;
        }
        return;
      }
      if (typeof el?.scrollIntoView === "function") {
        el.scrollIntoView({ behavior, block: "start" });
      }
    },
    [],
  );

  // Restore last reading chapter ONCE per chapter-set / mode load (never re-run on live scroll updates)
  const chaptersKey = `${pdfTextViewActive ? "text" : format}:${chapters[0]?.id ?? ""}:${chapters.length}`;
  useEffect(() => {
    if (!initialLocation || chapters.length === 0) return;
    if (restoredChaptersKeyRef.current === chaptersKey) return;
    restoredChaptersKeyRef.current = chaptersKey;

    let targetIdx = -1;
    let scrollRatio = 0;
    const chParsed = parseChapterLocation(initialLocation);
    if (chParsed) {
      targetIdx = chapters.findIndex((c) => c.id === chParsed.chapterId);
      scrollRatio = chParsed.scrollRatio;
    } else {
      const pageMatch = initialLocation.match(/^(?:page|pdf-text):(\d+)$/);
      if (pageMatch?.[1]) {
        const pageNum = Number(pageMatch[1]);
        targetIdx = Math.max(0, Math.min(chapters.length - 1, pageNum - 1));
      }
    }
    if (targetIdx !== -1) {
      setActiveChapterIdx(targetIdx);
      lastReportedLocationRef.current = initialLocation;
      const targetChapter = chapters[targetIdx];
      if (targetChapter) {
        if (readingMode === "scrolled") {
          suppressScrollUntilRef.current = Date.now() + 900;
          window.setTimeout(() => {
            scrollToChapterPosition(targetChapter.id, scrollRatio, "auto");
          }, 80);
        } else {
          pendingScrollRestoreRef.current = { chapterId: targetChapter.id, scrollRatio };
          if (scrollRatio > 0) {
            suppressScrollUntilRef.current = Date.now() + 900;
            window.setTimeout(() => {
              const container = mainScrollRef.current;
              if (container && container.scrollHeight > container.clientHeight) {
                const maxScroll = container.scrollHeight - container.clientHeight;
                container.scrollTop = Math.round(maxScroll * scrollRatio);
              }
            }, 80);
          }
        }
      }
    }
  }, [chaptersKey, initialLocation, chapters, readingMode, scrollToChapterPosition]);

  const focusMode = !leftOpen && !rightOpen;
  const activeChapter = chapters[activeChapterIdx] ?? chapters[0] ?? null;

  // When switching into scrolled mode (async preference load or manual toggle), scroll to active chapter
  useEffect(() => {
    const prevMode = prevReadingModeRef.current;
    prevReadingModeRef.current = readingMode;
    if (readingMode !== "scrolled" || prevMode === "scrolled" || chapters.length === 0) return;

    const pending = pendingScrollRestoreRef.current;
    pendingScrollRestoreRef.current = null;
    const targetId = pending?.chapterId ?? activeChapter?.id;
    const targetRatio = pending?.scrollRatio ?? 0;
    if (!targetId) return;

    suppressScrollUntilRef.current = Date.now() + 900;
    window.setTimeout(() => {
      scrollToChapterPosition(targetId, targetRatio, "auto");
    }, 80);
  }, [readingMode, chapters, activeChapter, scrollToChapterPosition]);

  useEffect(() => {
    onActiveChapterChange?.(activeChapter);
  }, [activeChapter, onActiveChapterChange]);

  const chapterTexts = useMemo(() => chapters.map((c) => c.text), [chapters]);

  const updateChapterIndex = useCallback(
    (nextIdx: number) => {
      setActiveChapterIdx(nextIdx);
      pendingScrollRestoreRef.current = null;
      setShowScrollTop(false);
      if (readingMode === "paginated") {
        suppressScrollUntilRef.current = Date.now() + 300;
        if (mainScrollRef.current) {
          mainScrollRef.current.scrollTop = 0;
        }
        if (typeof window.scrollTo === "function") {
          window.scrollTo({ top: 0, behavior: "auto" });
        }
      } else {
        suppressScrollUntilRef.current = 0;
      }
      if (!renderCustomCanvas && chapters.length > 0 && onProgressChange) {
        const pct = computeWeightedBookProgress(chapterTexts, nextIdx, 0);
        const ch = chapters[nextIdx];
        const loc = `chapter:${ch?.id ?? nextIdx + 1}`;
        lastReportedLocationRef.current = loc;
        onProgressChange(pct, loc);
      }
    },
    [chapters, chapterTexts, onProgressChange, readingMode, renderCustomCanvas],
  );

  const goPrevChapter = useCallback(() => {
    const nextIdx = Math.max(0, activeChapterIdx - 1);
    updateChapterIndex(nextIdx);
  }, [activeChapterIdx, updateChapterIndex]);

  const goNextChapter = useCallback(() => {
    const nextIdx = Math.min(Math.max(0, chapters.length - 1), activeChapterIdx + 1);
    updateChapterIndex(nextIdx);
  }, [activeChapterIdx, chapters.length, updateChapterIndex]);

  const shortcutHandlers = useMemo(
    () => ({
      onToggleLeftSidebar: () => setLeftOpen((prev) => !prev),
      onToggleRightSidebar: () => setRightOpen((prev) => !prev),
      onToggleFocusMode: () => {
        if (leftOpen || rightOpen) {
          setLeftOpen(false);
          setRightOpen(false);
        } else {
          setLeftOpen(true);
        }
      },
      onToggleCropMode:
        format === "pdf" && !pdfTextViewActive ? () => setCropMode((prev) => !prev) : undefined,
      onToggleCheatsheet: () => setCheatsheetOpen((prev) => !prev),
      onPrevPage: readingMode === "paginated" ? goPrevChapter : undefined,
      onNextPage: readingMode === "paginated" ? goNextChapter : undefined,
      onScrollBy: (deltaY: number, smooth = false) => {
        const el = mainScrollRef.current;
        if (!el) return;
        if (typeof el.scrollBy === "function") {
          el.scrollBy({ top: deltaY, behavior: smooth ? "smooth" : "auto" });
        } else {
          el.scrollTop += deltaY;
        }
      },
      getPageScrollStep: () =>
        Math.max(240, Math.round((mainScrollRef.current?.clientHeight || 600) * 0.85)),
    }),
    [leftOpen, rightOpen, format, pdfTextViewActive, readingMode, goPrevChapter, goNextChapter],
  );

  useReaderShortcuts(shortcutHandlers);

  // Close overlays / exit crop mode on Escape
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (cheatsheetOpen) {
        event.preventDefault();
        setCheatsheetOpen(false);
      } else if (activeFootnote) {
        event.preventDefault();
        setActiveFootnote(null);
      } else if (activeMarkPopover) {
        event.preventDefault();
        setActiveMarkPopover(null);
      } else if (appearanceOpen) {
        event.preventDefault();
        setAppearanceOpen(false);
      } else if (floatingSelection) {
        event.preventDefault();
        setFloatingSelection(null);
      } else if (cropMode) {
        event.preventDefault();
        setCropMode(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    cheatsheetOpen,
    activeFootnote,
    activeMarkPopover,
    appearanceOpen,
    floatingSelection,
    cropMode,
  ]);

  useEffect(() => {
    if (!activeFootnote) return;
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (target && footnotePopoverRef.current?.contains(target)) return;
      setActiveFootnote(null);
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown, { passive: true });
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
    };
  }, [activeFootnote]);

  useEffect(() => {
    if (!activeMarkPopover) return;
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (target && markPopoverRef.current?.contains(target)) return;
      setActiveMarkPopover(null);
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown, { passive: true });
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
    };
  }, [activeMarkPopover]);

  const handleMarkClick = useCallback(
    (mark: ReaderHighlightMark, rect: DOMRect) => {
      if (!onUpdateHighlight && !onDeleteHighlight) return;
      setFloatingSelection(null);
      setActiveFootnote(null);
      const pos = computeClampedToolbarPos(rect, 280, 160);
      setActiveMarkPopover({
        mark,
        top: pos.top,
        left: pos.left,
        noteDraft: mark.noteMarkdown ?? "",
      });
    },
    [onUpdateHighlight, onDeleteHighlight],
  );

  const handleFootnoteClick = useCallback(
    (id: string, text: string, rect: DOMRect, targetChapterId?: string) => {
      setFloatingSelection(null);
      setActiveMarkPopover(null);
      const pos = computeClampedToolbarPos(rect, 300, 140);
      setActiveFootnote({
        id,
        text,
        top: pos.top,
        left: pos.left,
        ...(targetChapterId ? { targetChapterId } : {}),
      });
    },
    [],
  );

  const bookReadingMinutes = useMemo(
    () => (chapters.length > 0 ? estimateReadingMinutes(chapterTexts.join("\n")) : 0),
    [chapters.length, chapterTexts],
  );

  const computedProgress =
    typeof progressPercent === "number"
      ? Math.max(0, Math.min(100, Math.round(progressPercent)))
      : computeWeightedBookProgress(chapterTexts, activeChapterIdx, 0);

  const searchHits = useMemo(
    () => searchBookChapters(chapters, searchQuery),
    [chapters, searchQuery],
  );
  const tocChapters = useMemo(
    () => (chapters.some((c) => c.inToc) ? chapters.filter((c) => c.inToc) : chapters),
    [chapters],
  );

  const handleSelectChapterById = useCallback(
    (chapterId: string) => {
      const idx = chapters.findIndex((c) => c.id === chapterId);
      if (idx !== -1) {
        updateChapterIndex(idx);
        onSelectChapter?.(chapterId);
        if (readingMode === "scrolled") {
          suppressScrollUntilRef.current = Date.now() + 1000;
          const el = document.getElementById(`chapter-${chapterId}`);
          if (typeof el?.scrollIntoView === "function") {
            el.scrollIntoView({ behavior: "smooth", block: "start" });
          }
        } else if (typeof mainScrollRef.current?.scrollTo === "function") {
          suppressScrollUntilRef.current = Date.now() + 500;
          mainScrollRef.current.scrollTo({ top: 0, behavior: "smooth" });
        }
      }
    },
    [chapters, onSelectChapter, readingMode, updateChapterIndex],
  );

  // External jump request (e.g. clicking a note card in the right sidebar or /notes)
  const lastJumpSeqRef = useRef<number>(0);
  useEffect(() => {
    if (!jumpToChapter || jumpToChapter.seq === lastJumpSeqRef.current) return;
    if (chapters.length === 0) return;
    lastJumpSeqRef.current = jumpToChapter.seq;

    let targetChapterId = jumpToChapter.id;
    let idx = chapters.findIndex((c) => c.id === targetChapterId);
    if (idx === -1 && jumpToChapter.annotationId) {
      const targetHl = highlights.find((h) => h.id === jumpToChapter.annotationId);
      if (targetHl?.textQuote) {
        const fallbackIdx = chapters.findIndex((c) => c.text.includes(targetHl.textQuote));
        if (fallbackIdx !== -1) {
          idx = fallbackIdx;
          targetChapterId = chapters[fallbackIdx]!.id;
        }
      }
    }

    if (idx !== -1) {
      if (jumpToChapter.annotationId) {
        const annId = jumpToChapter.annotationId;
        suppressScrollUntilRef.current = Date.now() + 1000;
        updateChapterIndex(idx);
        onSelectChapter?.(targetChapterId);
        window.setTimeout(() => {
          const markEl = document.querySelector<HTMLElement>(`mark[data-annotation-id="${annId}"]`);
          if (markEl && typeof markEl.scrollIntoView === "function") {
            markEl.scrollIntoView({ behavior: "smooth", block: "center" });
            setFocusedAnnotationId(annId);
            if (focusTimerRef.current !== null) window.clearTimeout(focusTimerRef.current);
            focusTimerRef.current = window.setTimeout(() => {
              setFocusedAnnotationId((prev) => (prev === annId ? null : prev));
            }, 1500);
          } else if (readingMode === "scrolled") {
            document
              .getElementById(`chapter-${targetChapterId}`)
              ?.scrollIntoView({ behavior: "smooth", block: "start" });
          }
        }, 80);
      } else {
        handleSelectChapterById(targetChapterId);
      }
    }
  }, [
    jumpToChapter,
    chapters,
    highlights,
    readingMode,
    updateChapterIndex,
    onSelectChapter,
    handleSelectChapterById,
  ]);

  const handleMainScroll = () => {
    if (mainScrollRef.current) {
      setShowScrollTop(mainScrollRef.current.scrollTop > 300);
    }
    if (!onProgressChange || !mainScrollRef.current) return;
    if (Date.now() < suppressScrollUntilRef.current) return;
    if (scrollThrottleRef.current !== null) return;

    scrollThrottleRef.current = window.setTimeout(() => {
      scrollThrottleRef.current = null;
      const container = mainScrollRef.current;
      if (!container) return;

      if (readingMode === "paginated") {
        if (renderCustomCanvas || !activeChapter || chapters.length === 0) return;
        const scrollable = container.scrollHeight - container.clientHeight;
        if (scrollable <= 40) return;
        const rawRatio = Math.min(1, Math.max(0, container.scrollTop / scrollable));
        const quantizedRatio = Math.min(0.95, Math.round(rawRatio * 20) / 20);
        const pct = computeWeightedBookProgress(
          chapterTexts,
          activeChapterIdx,
          rawRatio >= 0.98 ? 1 : rawRatio,
        );
        const loc =
          quantizedRatio > 0
            ? `chapter:${activeChapter.id}@${quantizedRatio.toFixed(2)}`
            : `chapter:${activeChapter.id}`;
        if (lastReportedLocationRef.current !== loc) {
          lastReportedLocationRef.current = loc;
          onProgressChange(pct, loc);
        }
        return;
      }

      const containerTop = container.getBoundingClientRect().top;

      // 1. Check PDF pages if rendered inside custom canvas
      const pdfPages = Array.from(
        container.querySelectorAll<HTMLElement>('[id^="pdf-page-anchor-"]'),
      );
      if (pdfPages.length > 0) {
        let bestPage = 1;
        for (const el of pdfPages) {
          const top = el.getBoundingClientRect().top - containerTop;
          if (top <= 140) {
            const num = Number(el.id.replace("pdf-page-anchor-", ""));
            if (num >= 1) bestPage = num;
          }
        }
        const total = Math.max(chapters.length, pdfPages.length);
        const pct = Math.min(100, Math.round((bestPage / total) * 100));
        const loc = `page:${bestPage}`;
        if (lastReportedLocationRef.current !== loc) {
          lastReportedLocationRef.current = loc;
          onProgressChange(pct, loc);
        }
        return;
      }

      // 2. Check EPUB / OCR text chapters
      if (chapters.length > 0) {
        let bestIdx = 0;
        let bestEl: HTMLElement | null = null;
        for (let i = 0; i < chapters.length; i++) {
          const ch = chapters[i]!;
          const el = document.getElementById(`chapter-${ch.id}`);
          if (el && el.getBoundingClientRect().top - containerTop <= 140) {
            bestIdx = i;
            bestEl = el;
          }
        }
        const ch = chapters[bestIdx];
        let rawRatio = 0;
        if (bestEl && bestEl.offsetHeight > 0) {
          const passed = Math.max(0, containerTop - bestEl.getBoundingClientRect().top);
          rawRatio = Math.min(1, Math.max(0, passed / bestEl.offsetHeight));
        }
        const quantizedRatio = Math.min(0.95, Math.round(rawRatio * 20) / 20);
        const atBottom =
          container.scrollHeight > container.clientHeight &&
          container.scrollTop + container.clientHeight >= container.scrollHeight - 24;
        const pct = atBottom ? 100 : computeWeightedBookProgress(chapterTexts, bestIdx, rawRatio);
        const loc =
          quantizedRatio > 0
            ? `chapter:${ch?.id ?? bestIdx + 1}@${quantizedRatio.toFixed(2)}`
            : `chapter:${ch?.id ?? bestIdx + 1}`;
        if (lastReportedLocationRef.current !== loc) {
          lastReportedLocationRef.current = loc;
          setActiveChapterIdx(bestIdx);
          onProgressChange(pct, loc);
        }
      }
    }, 350);
  };

  const handleScrollToTop = () => {
    if (mainScrollRef.current && typeof mainScrollRef.current.scrollTo === "function") {
      mainScrollRef.current.scrollTo({ top: 0, behavior: "smooth" });
    }
    if (typeof window.scrollTo === "function") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  // Re-clamp floating HighlightToolbar using its actual measured width/height so it never overflows edges
  useLayoutEffect(() => {
    if (!floatingSelection || !floatingToolbarRef.current) return;
    const width = floatingToolbarRef.current.offsetWidth || DEFAULT_TOOLBAR_WIDTH;
    const height = floatingToolbarRef.current.offsetHeight || DEFAULT_TOOLBAR_HEIGHT;
    const next = computeClampedToolbarPos(floatingSelection.anchor, width, height);
    if (next.left !== floatingSelection.left || next.top !== floatingSelection.top) {
      setFloatingSelection((prev) => (prev ? { ...prev, left: next.left, top: next.top } : null));
    }
  }, [floatingSelection]);

  // Auto-dismiss floating toolbar when clicking outside or clearing text selection
  useEffect(() => {
    if (!floatingSelection) return;

    const handlePointerDownOutside = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node | null;
      if (target && floatingToolbarRef.current?.contains(target)) {
        return;
      }
      setFloatingSelection(null);
    };

    const handleSelectionChange = () => {
      if (document.activeElement && floatingToolbarRef.current?.contains(document.activeElement)) {
        return;
      }
      const text = window.getSelection()?.toString().trim() ?? "";
      if (!text) {
        setFloatingSelection(null);
      }
    };

    document.addEventListener("mousedown", handlePointerDownOutside);
    document.addEventListener("touchstart", handlePointerDownOutside);
    document.addEventListener("selectionchange", handleSelectionChange);
    return () => {
      document.removeEventListener("mousedown", handlePointerDownOutside);
      document.removeEventListener("touchstart", handlePointerDownOutside);
      document.removeEventListener("selectionchange", handleSelectionChange);
    };
  }, [floatingSelection]);

  const handleCanvasSelection = (chapterTitle: string, location: string) => {
    const sel = window.getSelection();
    const selectedText = sel?.toString().trim() ?? "";
    if (!selectedText) {
      setFloatingSelection(null);
      return;
    }

    let anchor = { left: 240, right: 320, top: 168, bottom: 192 };
    let context: { textPrefix?: string; textSuffix?: string } = {};
    if (sel && sel.rangeCount > 0) {
      const range = sel.getRangeAt(0);
      context = extractSelectionContext(range);
      const rect =
        typeof range.getBoundingClientRect === "function" ? range.getBoundingClientRect() : null;
      if (rect && (rect.width > 0 || rect.height > 0)) {
        anchor = {
          left: rect.left,
          right: rect.right || rect.left + rect.width,
          top: rect.top,
          bottom: rect.bottom || rect.top + rect.height,
        };
      }
    }

    const pos = computeClampedToolbarPos(anchor);
    setFloatingSelection({
      text: selectedText,
      ...context,
      chapterTitle,
      location,
      anchor,
      top: pos.top,
      left: pos.left,
    });
  };

  const handlePickHighlightColor = (colorKey: HighlightColorKey) => {
    if (!floatingSelection) return;
    onCreateHighlight?.({
      colorKey,
      textQuote: floatingSelection.text,
      ...(floatingSelection.textPrefix ? { textPrefix: floatingSelection.textPrefix } : {}),
      ...(floatingSelection.textSuffix ? { textSuffix: floatingSelection.textSuffix } : {}),
      chapterTitle: floatingSelection.chapterTitle,
      location: floatingSelection.location,
    });
    window.getSelection()?.removeAllRanges();
    setFloatingSelection(null);
  };

  const handleFloatingAskAi = (
    mode: "explain" | "translate" | "ask",
    text: string,
    question?: string,
  ) => {
    onAskAi?.(
      mode,
      text,
      question,
      floatingSelection
        ? { chapterTitle: floatingSelection.chapterTitle, location: floatingSelection.location }
        : undefined,
    );
    setRightOpen(true);
    setFloatingSelection(null);
  };

  const visibleChapters =
    readingMode === "scrolled" ? chapters : activeChapter ? [activeChapter] : [];

  return (
    <div
      data-testid="reader-shell"
      data-focus-mode={String(focusMode)}
      data-crop-mode={String(cropMode)}
      data-reading-mode={readingMode}
      className="h-[calc(100vh-53px)] flex flex-col relative overflow-hidden"
      style={{ backgroundColor: "var(--bg-canvas)", color: "var(--text-primary)" }}
    >
      {/* Fixed Reader Toolbar */}
      <header
        data-testid="reader-toolbar"
        className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b text-sm z-20"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex items-center gap-2">
          <button
            type="button"
            title="目錄（快捷鍵 [）"
            onClick={() => setLeftOpen((v) => !v)}
            className="px-2.5 py-1 text-xs border cursor-pointer"
            style={{ borderRadius: "var(--radius-sm)", borderColor: "var(--border-subtle)" }}
          >
            目錄
          </button>
          <span className="font-medium truncate max-w-xs">{title}</span>
          {bookReadingMinutes > 0 && (
            <span
              data-testid="chapter-reading-time"
              className="text-xs shrink-0"
              style={{ color: "var(--text-muted)" }}
            >
              本書閱讀預計 {bookReadingMinutes} 分鐘
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 relative">
          {appearance && onUpdateAppearance && (
            <button
              type="button"
              aria-label="外觀設定"
              aria-expanded={appearanceOpen}
              onClick={() => setAppearanceOpen((v) => !v)}
              className="px-2.5 py-1 text-xs font-medium border cursor-pointer"
              style={{
                borderRadius: "var(--radius-sm)",
                borderColor: appearanceOpen ? "var(--accent-primary)" : "var(--border-subtle)",
                backgroundColor: appearanceOpen ? "var(--accent-subtle)" : "transparent",
                color: appearanceOpen ? "var(--accent-primary)" : "var(--text-primary)",
              }}
            >
              Aa
            </button>
          )}
          <button
            type="button"
            onClick={() => setReadingMode((m) => (m === "paginated" ? "scrolled" : "paginated"))}
            className="px-2 py-1 text-xs border cursor-pointer"
            style={{ borderRadius: "var(--radius-sm)", borderColor: "var(--border-subtle)" }}
          >
            {readingMode === "paginated" ? "連續捲動" : "分頁模式"}
          </button>
          {format === "pdf" && onTogglePdfTextView && (
            <button
              type="button"
              disabled={pdfConvertingText}
              onClick={onTogglePdfTextView}
              className="px-2 py-1 text-xs border cursor-pointer disabled:opacity-50"
              style={{
                borderRadius: "var(--radius-sm)",
                borderColor: pdfTextViewActive ? "var(--accent-primary)" : "var(--border-subtle)",
                backgroundColor: pdfTextViewActive ? "var(--accent-subtle)" : "transparent",
                color: pdfTextViewActive ? "var(--accent-primary)" : "var(--text-primary)",
              }}
            >
              {pdfConvertingText
                ? "整份轉換中..."
                : pdfTextViewActive
                  ? "切回原版 PDF"
                  : "整份轉文字 (OCR)"}
            </button>
          )}
          {format === "pdf" && !pdfTextViewActive && (
            <button
              type="button"
              title="區域截圖（快捷鍵 S）"
              onClick={() => setCropMode((v) => !v)}
              className="px-2.5 py-1 text-xs border cursor-pointer"
              style={{
                borderRadius: "var(--radius-sm)",
                borderColor: cropMode ? "var(--accent-primary)" : "var(--border-subtle)",
                backgroundColor: cropMode ? "var(--accent-subtle)" : "transparent",
                color: cropMode ? "var(--accent-primary)" : "var(--text-primary)",
              }}
            >
              {cropMode ? "結束截圖" : "區域截圖"}
            </button>
          )}
          <button
            type="button"
            title="筆記（快捷鍵 ]）"
            onClick={() => setRightOpen((v) => !v)}
            className="px-2.5 py-1 text-xs border cursor-pointer"
            style={{ borderRadius: "var(--radius-sm)", borderColor: "var(--border-subtle)" }}
          >
            筆記
          </button>
        </div>
      </header>

      {/* Subtle 2px Reading Progress Bar */}
      <div
        role="progressbar"
        data-testid="reader-progress-bar"
        aria-label="閱讀進度"
        aria-valuenow={computedProgress}
        aria-valuemin={0}
        aria-valuemax={100}
        className="shrink-0 h-0.5 w-full"
        style={{ backgroundColor: "var(--border-subtle)" }}
      >
        <div
          className="h-full transition-all"
          style={{
            width: `${computedProgress}%`,
            backgroundColor: "var(--accent-primary)",
          }}
        />
      </div>

      {/* Aa Instant Appearance Popover */}
      {appearanceOpen && appearance && onUpdateAppearance && (
        <ReaderAppearancePopover
          appearance={appearance}
          typography={typography}
          onUpdateAppearance={onUpdateAppearance}
          onUpdateTypography={updateTypography}
          onClose={() => setAppearanceOpen(false)}
        />
      )}

      {/* Independent Scrollable 3-Column Area (Overlay Drawers on Mobile < 768px) */}
      <div className="flex flex-1 min-h-0 overflow-hidden relative">
        {(leftOpen || rightOpen) && (
          <div
            data-testid="mobile-sidebar-backdrop"
            aria-hidden="true"
            onClick={() => {
              setLeftOpen(false);
              setRightOpen(false);
            }}
            className="absolute inset-0 z-30 md:hidden"
            style={{ backgroundColor: "rgba(0, 0, 0, 0.35)" }}
          />
        )}

        {leftOpen && (
          <aside
            data-testid="left-sidebar"
            className="absolute inset-y-0 left-0 z-40 w-72 max-w-[85vw] md:static md:z-auto md:max-w-none shrink-0 h-full border-r p-4 space-y-4 overflow-y-auto shadow-lg md:shadow-none"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <input
              type="search"
              aria-label="書內全文搜尋"
              placeholder="搜尋本書內容..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs border"
              style={{
                borderRadius: "var(--radius-sm)",
                backgroundColor: "var(--bg-subtle)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            />

            {searchQuery.trim() ? (
              <ul className="space-y-1.5">
                {searchHits.map((hit, idx) => (
                  <li key={`${hit.chapterId}-${idx}`}>
                    <button
                      type="button"
                      onClick={() => handleSelectChapterById(hit.chapterId)}
                      className="w-full text-left p-2 text-xs border cursor-pointer"
                      style={{
                        borderRadius: "var(--radius-sm)",
                        borderColor: "var(--border-subtle)",
                        backgroundColor: "var(--bg-elevated)",
                      }}
                    >
                      <div className="font-medium">{hit.chapterTitle}</div>
                      <div style={{ color: "var(--text-secondary)" }}>{hit.snippet}</div>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <ul className="space-y-1">
                {tocChapters.map((ch) => (
                  <li key={ch.id}>
                    <button
                      type="button"
                      onClick={() => handleSelectChapterById(ch.id)}
                      className="w-full text-left pr-2 py-1.5 text-xs cursor-pointer"
                      style={{
                        paddingLeft: `${8 + (ch.tocLevel ?? 0) * 14}px`,
                        borderRadius: "var(--radius-sm)",
                        backgroundColor:
                          ch.id === activeChapter?.id ? "var(--accent-subtle)" : "transparent",
                        color:
                          ch.id === activeChapter?.id
                            ? "var(--accent-primary)"
                            : "var(--text-primary)",
                      }}
                    >
                      {ch.title}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </aside>
        )}

        <main
          ref={mainScrollRef}
          onScroll={handleMainScroll}
          data-testid="reader-scroll-container"
          className="flex-1 h-full overflow-y-auto px-6 py-8 md:px-10"
          style={{
            fontFamily: "var(--reader-font-family)",
            fontSize: "var(--reader-font-size)",
            lineHeight: "var(--reader-line-height)",
          }}
        >
          <div className="max-w-4xl mx-auto w-full flex flex-col justify-between min-h-full">
            {renderCustomCanvas ? (
              renderCustomCanvas({
                readingMode,
                cropMode,
                onExitCropMode: () => setCropMode(false),
                onTextSelection: ({ pageNumber, text, top, left }) => {
                  const anchor = {
                    left,
                    right: left + 80,
                    top: top + 48,
                    bottom: top + 72,
                  };
                  const pos = computeClampedToolbarPos(anchor);
                  setFloatingSelection({
                    text,
                    chapterTitle: `第 ${pageNumber} 頁`,
                    location: `page:${pageNumber}`,
                    anchor,
                    top: pos.top,
                    left: pos.left,
                  });
                },
              })
            ) : (
              <>
                <div
                  data-testid="reader-content-column"
                  className="mx-auto w-full space-y-14"
                  style={{
                    maxWidth: typography.contentWidth,
                    textAlign: typography.textAlign,
                    letterSpacing: typography.letterSpacing,
                  }}
                >
                  {visibleChapters.map((ch) => {
                    const paragraphs = ch.text
                      .split(/\n{2,}/)
                      .map((p) => p.trim())
                      .filter(Boolean);
                    const chapterLocation = ch.id.startsWith("pdf-text-")
                      ? `pdf-text:${ch.id.replace("pdf-text-", "")}`
                      : `chapter:${ch.id}`;
                    return (
                      <article
                        key={ch.id}
                        id={`chapter-${ch.id}`}
                        data-testid={`chapter-article-${ch.id}`}
                        onMouseUp={() => handleCanvasSelection(ch.title, chapterLocation)}
                        onTouchEnd={() => handleCanvasSelection(ch.title, chapterLocation)}
                      >
                        {ch.title && (
                          <h1
                            data-testid={ch.id === activeChapter?.id ? "active-chapter" : undefined}
                            className="text-[1.55em] font-bold leading-snug tracking-tight mb-7 pb-3 border-b"
                            style={{ borderColor: "var(--border-subtle)" }}
                          >
                            {ch.title}
                          </h1>
                        )}
                        <div className="flex flex-col" style={{ rowGap: typography.paragraphGap }}>
                          {ch.blocks && ch.blocks.length > 0
                            ? ch.blocks.map((block, bIdx) => {
                                if (block.type === "image") {
                                  return (
                                    <figure key={bIdx} className="my-5 text-center space-y-1.5">
                                      <img
                                        src={block.src}
                                        alt={block.alt ?? ""}
                                        className="max-w-full h-auto mx-auto border"
                                        style={{
                                          borderRadius: "var(--radius-sm)",
                                          borderColor: "var(--border-subtle)",
                                        }}
                                      />
                                      {block.alt && (
                                        <figcaption
                                          className="text-xs"
                                          style={{ color: "var(--text-muted)" }}
                                        >
                                          {block.alt}
                                        </figcaption>
                                      )}
                                    </figure>
                                  );
                                }
                                if (block.type === "heading") {
                                  if (block.level === 2) {
                                    return (
                                      <h2
                                        key={bIdx}
                                        className="text-[1.28em] font-semibold leading-snug mt-6 mb-1"
                                      >
                                        {renderHighlightedText(
                                          block.text,
                                          highlights,
                                          handleMarkClick,
                                          focusedAnnotationId,
                                        )}
                                      </h2>
                                    );
                                  }
                                  return (
                                    <h3
                                      key={bIdx}
                                      className="text-[1.12em] font-semibold leading-snug mt-4 mb-0.5"
                                    >
                                      {renderHighlightedText(
                                        block.text,
                                        highlights,
                                        handleMarkClick,
                                        focusedAnnotationId,
                                      )}
                                    </h3>
                                  );
                                }
                                if (block.type === "table") {
                                  return (
                                    <div key={bIdx} className="overflow-x-auto my-4">
                                      <table
                                        className="w-full text-sm border-collapse border"
                                        style={{ borderColor: "var(--border-subtle)" }}
                                      >
                                        {block.headers.length > 0 && (
                                          <thead style={{ backgroundColor: "var(--bg-subtle)" }}>
                                            <tr>
                                              {block.headers.map((header, hIdx) => (
                                                <th
                                                  key={hIdx}
                                                  className="px-3 py-2 text-left font-semibold border"
                                                  style={{ borderColor: "var(--border-subtle)" }}
                                                >
                                                  {header}
                                                </th>
                                              ))}
                                            </tr>
                                          </thead>
                                        )}
                                        <tbody>
                                          {block.rows.map((row, rIdx) => (
                                            <tr key={rIdx}>
                                              {row.map((cell, cIdx) => (
                                                <td
                                                  key={cIdx}
                                                  className="px-3 py-2 border align-top"
                                                  style={{ borderColor: "var(--border-subtle)" }}
                                                >
                                                  {cell}
                                                </td>
                                              ))}
                                            </tr>
                                          ))}
                                        </tbody>
                                      </table>
                                    </div>
                                  );
                                }
                                if (block.type === "blockquote") {
                                  return (
                                    <blockquote
                                      key={bIdx}
                                      className="pl-4 py-1 border-l-3 italic"
                                      style={{
                                        borderColor: "var(--accent-primary)",
                                        color: "var(--text-secondary)",
                                      }}
                                    >
                                      {block.runs && block.runs.length > 0
                                        ? renderRunsWithHighlights(
                                            block.runs,
                                            highlights,
                                            handleMarkClick,
                                            ch.footnotes,
                                            handleFootnoteClick,
                                            focusedAnnotationId,
                                            ch.footnoteTargets,
                                          )
                                        : renderHighlightedText(
                                            block.text,
                                            highlights,
                                            handleMarkClick,
                                            focusedAnnotationId,
                                          )}
                                    </blockquote>
                                  );
                                }
                                if (block.type === "list") {
                                  const ListTag = block.ordered ? "ol" : "ul";
                                  return (
                                    <ListTag
                                      key={bIdx}
                                      className={`pl-6 space-y-1.5 ${block.ordered ? "list-decimal" : "list-disc"}`}
                                    >
                                      {block.items.map((item, iIdx) => (
                                        <li key={iIdx} className="break-words">
                                          {renderHighlightedText(
                                            item,
                                            highlights,
                                            handleMarkClick,
                                            focusedAnnotationId,
                                          )}
                                        </li>
                                      ))}
                                    </ListTag>
                                  );
                                }
                                return (
                                  <p
                                    key={bIdx}
                                    className={
                                      block.isFootnote
                                        ? "break-words text-[0.85em] pl-3 border-l-2"
                                        : "break-words"
                                    }
                                    style={
                                      block.isFootnote
                                        ? {
                                            color: "var(--text-secondary)",
                                            borderColor: "var(--border-subtle)",
                                          }
                                        : undefined
                                    }
                                  >
                                    {block.runs && block.runs.length > 0
                                      ? renderRunsWithHighlights(
                                          block.runs,
                                          highlights,
                                          handleMarkClick,
                                          ch.footnotes,
                                          handleFootnoteClick,
                                          focusedAnnotationId,
                                          ch.footnoteTargets,
                                        )
                                      : renderHighlightedText(
                                          block.text,
                                          highlights,
                                          handleMarkClick,
                                          focusedAnnotationId,
                                        )}
                                  </p>
                                );
                              })
                            : (paragraphs.length > 0 ? paragraphs : [ch.text]).map((para, pIdx) => (
                                <p key={pIdx} className="break-words">
                                  {renderHighlightedText(
                                    para,
                                    highlights,
                                    handleMarkClick,
                                    focusedAnnotationId,
                                  )}
                                </p>
                              ))}
                        </div>
                      </article>
                    );
                  })}
                </div>

                {readingMode === "paginated" && chapters.length > 1 && (
                  <footer
                    className="mt-12 pt-4 border-t flex items-center justify-between text-xs"
                    style={{
                      borderColor: "var(--border-subtle)",
                      fontFamily: "var(--font-ui)",
                      color: "var(--text-secondary)",
                    }}
                  >
                    <button
                      type="button"
                      disabled={activeChapterIdx === 0}
                      onClick={goPrevChapter}
                      className="px-3 py-1.5 border cursor-pointer disabled:opacity-40"
                      style={{
                        borderRadius: "var(--radius-sm)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      ← 上一章
                    </button>
                    <span data-testid="chapter-indicator">
                      {activeChapterIdx + 1} / {chapters.length}
                    </span>
                    <button
                      type="button"
                      disabled={activeChapterIdx >= chapters.length - 1}
                      onClick={goNextChapter}
                      className="px-3 py-1.5 border cursor-pointer disabled:opacity-40"
                      style={{
                        borderRadius: "var(--radius-sm)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      下一章 →
                    </button>
                  </footer>
                )}
              </>
            )}
          </div>
        </main>

        {rightOpen && (
          <aside
            data-testid="right-sidebar"
            className="absolute inset-y-0 right-0 z-40 w-90 max-w-[88vw] md:static md:z-auto md:max-w-none shrink-0 h-full border-l p-4 overflow-y-auto shadow-lg md:shadow-none"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {rightPanel ?? (
              <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                劃線筆記與 AI 助手
              </p>
            )}
          </aside>
        )}
      </div>

      {/* Subtle Bottom Reading HUD */}
      <footer
        data-testid="reader-hud"
        className="shrink-0 px-4 py-1.5 border-t flex items-center justify-between text-[11px]"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-muted)",
          fontFamily: "var(--font-ui)",
        }}
      >
        <span className="truncate max-w-[60%]">{activeChapter?.title || title}</span>
        <span>
          {computedProgress}%
          {bookReadingMinutes > 0 ? ` · 本書閱讀預計 ${bookReadingMinutes} 分鐘` : ""}
        </span>
      </footer>

      {/* Floating Scroll-to-Top Button */}
      {showScrollTop && (
        <button
          type="button"
          aria-label="回到頂端"
          onClick={handleScrollToTop}
          className="fixed bottom-12 right-5 z-30 px-3 py-1.5 text-xs font-medium border shadow-sm cursor-pointer"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-strong)",
            color: "var(--text-primary)",
            borderRadius: "var(--radius-md)",
          }}
        >
          ↑ 頂端
        </button>
      )}

      {floatingSelection && (
        <div
          ref={floatingToolbarRef}
          data-testid="floating-highlight-toolbar"
          className="fixed z-40 shadow-sm"
          style={{ top: `${floatingSelection.top}px`, left: `${floatingSelection.left}px` }}
        >
          <HighlightToolbar
            palette={palette}
            selectedText={floatingSelection.text}
            onSelectColor={handlePickHighlightColor}
            onAskAi={handleFloatingAskAi}
          />
        </div>
      )}

      {activeFootnote && (
        <ReaderFootnotePopover
          footnote={activeFootnote}
          popoverRef={footnotePopoverRef}
          onClose={() => setActiveFootnote(null)}
          onJumpToChapter={handleSelectChapterById}
        />
      )}

      {activeMarkPopover && (
        <ReaderMarkPopover
          popover={activeMarkPopover}
          popoverRef={markPopoverRef}
          palette={palette}
          canUpdate={Boolean(onUpdateHighlight)}
          onChangeColor={(id, colorKey) => {
            onUpdateHighlight?.(id, { colorKey });
            setActiveMarkPopover((prev) =>
              prev ? { ...prev, mark: { ...prev.mark, colorKey } } : null,
            );
          }}
          onChangeDraft={(noteDraft) =>
            setActiveMarkPopover((prev) => (prev ? { ...prev, noteDraft } : null))
          }
          onSaveNote={(id, noteMarkdown) => onUpdateHighlight?.(id, { noteMarkdown })}
          onDelete={onDeleteHighlight}
          onClose={() => setActiveMarkPopover(null)}
        />
      )}

      {cheatsheetOpen && <ReaderShortcutsModal onClose={() => setCheatsheetOpen(false)} />}
    </div>
  );
}
