import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent,
} from "react";
import { getDocument, GlobalWorkerOptions, type PDFDocumentProxy } from "pdfjs-dist";
import {
  getVirtualizedPageWindow,
  normalizeCropRect,
  type BookChapterContent,
  type Rect2D,
} from "@siftleaf/shared";
import { apiUrl } from "../../lib/api";

GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url,
).toString();

function isCjkChar(ch: string): boolean {
  return /[\u3000-\u9fff\uf900-\ufaff\uff00-\uffef]/.test(ch);
}

/**
 * Reconstructs readable paragraphs from PDF.js TextContent items using Y-coordinates and line breaks
 * instead of collapsing the entire page into a single wall of text.
 */
function reconstructPdfParagraphs(
  items: ReadonlyArray<{ str?: string; transform?: number[]; hasEOL?: boolean }>,
): string {
  const lines: Array<{ y: number; fontSize: number; text: string }> = [];

  for (const raw of items) {
    const str = raw.str ?? "";
    if (!str) continue;
    const tx = raw.transform ?? [];
    const y = tx[5] ?? 0;
    const fontSize = Math.max(8, Math.hypot(tx[0] ?? 12, tx[1] ?? 0));

    const prev = lines.at(-1);
    if (prev && Math.abs(prev.y - y) <= prev.fontSize * 0.45) {
      const lastChar = prev.text.slice(-1);
      const firstChar = str[0] ?? "";
      const needsSpace =
        prev.text.length > 0 &&
        !/\s/.test(lastChar) &&
        !/\s/.test(firstChar) &&
        !isCjkChar(lastChar) &&
        !isCjkChar(firstChar);
      prev.text += (needsSpace ? " " : "") + str;
    } else {
      lines.push({ y, fontSize, text: str });
    }
  }

  const paragraphs: string[] = [];
  let currentPara = "";

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const cleaned = line.text.trim();
    if (!cleaned) continue;

    if (!currentPara) {
      currentPara = cleaned;
      continue;
    }

    const prevLine = lines[i - 1];
    const verticalGap = prevLine ? Math.abs(prevLine.y - line.y) : 0;
    const isLargeGap = prevLine ? verticalGap > prevLine.fontSize * 1.55 : false;
    const endsSentence = /[。！？.!?:：」』"']$/.test(currentPara);
    const looksLikeHeading =
      cleaned.length <= 28 && /^(第.{1,6}[章節回頁]|Chapter\s+\d+|\d+\.\s)/i.test(cleaned);

    if (isLargeGap || looksLikeHeading || (endsSentence && currentPara.length > 80)) {
      paragraphs.push(currentPara);
      currentPara = cleaned;
    } else {
      const lastChar = currentPara.slice(-1);
      const firstChar = cleaned[0] ?? "";
      const joiner = isCjkChar(lastChar) || isCjkChar(firstChar) ? "" : " ";
      currentPara += joiner + cleaned;
    }
  }

  if (currentPara) {
    paragraphs.push(currentPara);
  }

  return paragraphs.join("\n\n");
}

/**
 * Converts an entire PDF (including scanned image-only PDFs) into selectable text chapters.
 * Uses embedded TextLayer first; falls back to /api/ai/ocr-page per page when a page has no text.
 */
export async function convertPdfToTextChapters(
  fileUrl: string,
  maxPages = 20,
): Promise<{ chapters: BookChapterContent[]; needsApiKey?: boolean }> {
  const res = await fetch(fileUrl, { credentials: "include" });
  if (!res.ok) throw new Error(`無法載入 PDF 檔案 (${res.status})`);
  const data = await res.arrayBuffer();
  const loadingTask = getDocument({ data });
  const doc = await loadingTask.promise;

  const chapters: BookChapterContent[] = [];
  const total = Math.min(doc.numPages, maxPages);

  try {
    for (let pageNum = 1; pageNum <= total; pageNum++) {
      const page = await doc.getPage(pageNum);
      const textContent = await page.getTextContent();
      const embeddedText = reconstructPdfParagraphs(
        textContent.items as Array<{ str?: string; transform?: number[]; hasEOL?: boolean }>,
      );

      if (embeddedText.length > 0) {
        chapters.push({
          id: `pdf-text-${pageNum}`,
          title: `第 ${pageNum} 頁`,
          text: embeddedText,
        });
        continue;
      }

      // Image-only page -> render to offscreen canvas and send to /api/ai/ocr-page
      const viewport = page.getViewport({ scale: 1.5 });
      const canvas = document.createElement("canvas");
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      const ctx = canvas.getContext("2d");
      let ocrText = `（第 ${pageNum} 頁無文字內容）`;

      if (ctx) {
        await page.render({ canvasContext: ctx, viewport, canvas }).promise;
        const dataUrl = canvas.toDataURL("image/png");
        const base64 = dataUrl.split(",")[1] ?? "";
        const ocrRes = await fetch(apiUrl("/api/ai/ocr-page"), {
          method: "POST",
          credentials: "include",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ imageBase64: base64, mimeType: "image/png" }),
        });
        if (ocrRes.status === 422) {
          return { chapters: [], needsApiKey: true };
        }
        if (ocrRes.ok) {
          const parsed = (await ocrRes.json()) as { text?: string };
          if (parsed.text) ocrText = parsed.text;
        }
      }

      chapters.push({
        id: `pdf-text-${pageNum}`,
        title: `第 ${pageNum} 頁 (OCR)`,
        text: ocrText,
      });
    }
  } finally {
    await loadingTask.destroy();
  }

  return { chapters };
}

export interface PdfTextSelectionPayload {
  pageNumber: number;
  text: string;
  top: number;
  left: number;
}

export interface PdfReaderCanvasProps {
  fileUrl: string;
  readingMode: "paginated" | "scrolled";
  cropMode: boolean;
  initialPage?: number;
  externalPage?: number;
  onDocumentLoaded?: (info: {
    numPages: number;
    chapters: BookChapterContent[];
    hasTextLayer: boolean;
  }) => void;
  onPageChange?: (page: number, totalPages: number) => void;
  onCaptureCrop?: (payload: { page: number; blob: Blob; cropRect: Rect2D }) => void;
  onTextSelection?: (payload: PdfTextSelectionPayload) => void;
}

interface TextSpanItem {
  str: string;
  left: number;
  top: number;
  fontSize: number;
}

interface PdfPageCanvasProps {
  pdfDoc: PDFDocumentProxy;
  pageNumber: number;
  scale: number;
  cropMode: boolean;
  estimatedWidth?: number;
  estimatedHeight?: number;
  onCaptureCrop?: (payload: { page: number; blob: Blob; cropRect: Rect2D }) => void;
  onTextSelection?: (payload: PdfTextSelectionPayload) => void;
}

function PdfPageCanvas({
  pdfDoc,
  pageNumber,
  scale,
  cropMode,
  estimatedWidth,
  estimatedHeight,
  onCaptureCrop,
  onTextSelection,
}: PdfPageCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [textSpans, setTextSpans] = useState<TextSpanItem[]>([]);
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [dragRect, setDragRect] = useState<Rect2D | null>(null);

  useEffect(() => {
    let cancelled = false;
    let renderTask: { cancel: () => void; promise: Promise<void> } | null = null;

    (async () => {
      const page = await pdfDoc.getPage(pageNumber);
      if (cancelled || !canvasRef.current) return;
      const viewport = page.getViewport({ scale });
      const canvas = canvasRef.current;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      canvas.width = viewport.width;
      canvas.height = viewport.height;
      renderTask = page.render({ canvasContext: ctx, viewport, canvas });
      try {
        await renderTask.promise;
      } catch {
        // Ignore cancelled render tasks
      }

      if (cancelled) return;
      try {
        const textContent = await page.getTextContent();
        if (cancelled) return;
        const spans: TextSpanItem[] = [];
        for (const item of textContent.items) {
          if ("str" in item && item.str.trim()) {
            const tx = item.transform as number[];
            const x = (tx[4] ?? 0) * scale;
            const y = viewport.height - (tx[5] ?? 0) * scale;
            const fontSize = Math.max(10, Math.hypot(tx[0] ?? 12, tx[1] ?? 0) * scale);
            spans.push({
              str: item.str,
              left: x,
              top: Math.max(0, y - fontSize),
              fontSize,
            });
          }
        }
        setTextSpans(spans);
      } catch {
        setTextSpans([]);
      }
    })();

    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [pdfDoc, pageNumber, scale]);

  const getLocalCoords = (e: MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(rect.width, e.clientX - rect.left)),
      y: Math.max(0, Math.min(rect.height, e.clientY - rect.top)),
      width: rect.width,
      height: rect.height,
    };
  };

  const handleMouseDown = (e: MouseEvent<HTMLDivElement>) => {
    if (!cropMode) return;
    const pt = getLocalCoords(e);
    setDragStart({ x: pt.x, y: pt.y });
    setDragRect({ x: pt.x, y: pt.y, width: 0, height: 0 });
  };

  const handleMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    if (!cropMode || !dragStart) return;
    const pt = getLocalCoords(e);
    setDragRect({
      x: Math.min(dragStart.x, pt.x),
      y: Math.min(dragStart.y, pt.y),
      width: Math.abs(pt.x - dragStart.x),
      height: Math.abs(pt.y - dragStart.y),
    });
  };

  const handleMouseUp = (e: MouseEvent<HTMLDivElement>) => {
    if (!cropMode || !dragStart || !dragRect || !canvasRef.current) {
      setDragStart(null);
      setDragRect(null);
      return;
    }

    const pt = getLocalCoords(e);
    const canvas = canvasRef.current;
    if (dragRect.width >= 10 && dragRect.height >= 10 && onCaptureCrop) {
      const norm = normalizeCropRect(
        dragRect,
        pt.width || canvas.width,
        pt.height || canvas.height,
      );
      const sx = Math.round(norm.x * canvas.width);
      const sy = Math.round(norm.y * canvas.height);
      const sw = Math.max(1, Math.round(norm.width * canvas.width));
      const sh = Math.max(1, Math.round(norm.height * canvas.height));

      const offscreen = document.createElement("canvas");
      offscreen.width = sw;
      offscreen.height = sh;
      const offCtx = offscreen.getContext("2d");
      if (offCtx) {
        offCtx.drawImage(canvas, sx, sy, sw, sh, 0, 0, sw, sh);
        offscreen.toBlob((blob) => {
          if (blob) {
            onCaptureCrop({ page: pageNumber, blob, cropRect: norm });
          }
        }, "image/png");
      }
    }

    setDragStart(null);
    setDragRect(null);
  };

  return (
    <div
      id={`pdf-page-anchor-${pageNumber}`}
      data-testid={`pdf-page-${pageNumber}`}
      className={`relative inline-block border ${cropMode ? "select-none" : "select-text"}`}
      style={{
        borderColor: "var(--border-subtle)",
        cursor: cropMode ? "crosshair" : "text",
        minWidth: estimatedWidth ? `${estimatedWidth}px` : undefined,
        minHeight: estimatedHeight ? `${estimatedHeight}px` : undefined,
      }}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
    >
      <canvas ref={canvasRef} className="block max-w-full h-auto" />
      {!cropMode && textSpans.length > 0 && (
        <div
          data-testid={`pdf-text-layer-${pageNumber}`}
          className="absolute inset-0 overflow-hidden"
          style={{ pointerEvents: "auto" }}
          onMouseUp={() => {
            if (!onTextSelection) return;
            const sel = window.getSelection();
            const text = sel?.toString().trim() ?? "";
            if (!text) return;
            let top = 120;
            let left = 240;
            if (sel && sel.rangeCount > 0) {
              const rect = sel.getRangeAt(0).getBoundingClientRect();
              if (rect.width > 0 || rect.height > 0) {
                top = Math.max(64, rect.top - 48);
                left = Math.max(16, rect.left);
              }
            }
            onTextSelection({ pageNumber, text, top, left });
          }}
        >
          {textSpans.map((span, idx) => (
            <span
              key={idx}
              style={{
                position: "absolute",
                left: `${span.left}px`,
                top: `${span.top}px`,
                fontSize: `${span.fontSize}px`,
                color: "transparent",
                whiteSpace: "pre",
                lineHeight: 1,
              }}
            >
              {span.str}
            </span>
          ))}
        </div>
      )}
      {cropMode && dragRect && dragRect.width > 2 && dragRect.height > 2 && (
        <div
          className="absolute border-2 pointer-events-none"
          style={{
            left: `${dragRect.x}px`,
            top: `${dragRect.y}px`,
            width: `${dragRect.width}px`,
            height: `${dragRect.height}px`,
            borderColor: "var(--accent-primary)",
            backgroundColor: "var(--accent-subtle)",
            opacity: 0.45,
          }}
        />
      )}
    </div>
  );
}

export function PdfReaderCanvas({
  fileUrl,
  readingMode,
  cropMode,
  initialPage = 1,
  externalPage,
  onDocumentLoaded,
  onPageChange,
  onCaptureCrop,
  onTextSelection,
}: PdfReaderCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(initialPage);
  const [visibleCenterPage, setVisibleCenterPage] = useState(initialPage);
  const [pageInput, setPageInput] = useState(String(initialPage));
  const [hasTextLayer, setHasTextLayer] = useState<boolean>(true);
  const [basePageSize, setBasePageSize] = useState<{ width: number; height: number } | null>(null);
  const [scale, setScale] = useState(1.25);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [restoringScroll, setRestoringScroll] = useState(
    () => readingMode === "scrolled" && initialPage > 1,
  );
  const initialPageRef = useRef(initialPage);
  const restoredScrollRef = useRef(false);
  const lastExternalPageRef = useRef<number | undefined>(externalPage);
  const prevReadingModeRef = useRef<"paginated" | "scrolled">(readingMode);

  // Sync visibleCenterPage when initialPage advances in scrolled mode (without reloading pdfDoc)
  useEffect(() => {
    if (readingMode === "scrolled" && initialPage >= 1 && initialPage <= numPages) {
      setVisibleCenterPage(initialPage);
    }
  }, [initialPage, numPages, readingMode]);

  // Observe page anchor visibility in scrolled mode to drive true canvas virtualization
  useEffect(() => {
    if (loading || numPages <= 0 || readingMode !== "scrolled") return;
    if (typeof IntersectionObserver === "undefined") return;
    const rootEl = containerRef.current?.closest('[data-testid="reader-scroll-container"]') ?? null;
    const observer = new IntersectionObserver(
      (entries) => {
        let bestPage: number | null = null;
        let bestRatio = 0;
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= bestRatio) {
            const num = Number((entry.target as HTMLElement).dataset.pageNumber);
            if (Number.isFinite(num) && num >= 1) {
              bestRatio = entry.intersectionRatio;
              bestPage = num;
            }
          }
        }
        if (bestPage !== null) {
          setVisibleCenterPage(bestPage);
        }
      },
      { root: rootEl, rootMargin: "200px 0px", threshold: [0.05, 0.25, 0.5] },
    );

    const nodes = containerRef.current?.querySelectorAll<HTMLElement>("[data-page-number]") ?? [];
    nodes.forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, [loading, numPages, readingMode]);

  // Sync initialPageRef only when switching to a different PDF fileUrl
  useEffect(() => {
    initialPageRef.current = initialPage;
  }, [fileUrl]); // eslint-disable-line react-hooks/exhaustive-deps

  // Handle explicit external jumps (e.g., TOC clicks) only when externalPage actually changes
  useEffect(() => {
    if (
      externalPage &&
      externalPage !== lastExternalPageRef.current &&
      externalPage >= 1 &&
      externalPage <= numPages
    ) {
      lastExternalPageRef.current = externalPage;
      setCurrentPage(externalPage);
      setVisibleCenterPage(externalPage);
      if (readingMode === "scrolled") {
        document
          .getElementById(`pdf-page-anchor-${externalPage}`)
          ?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
  }, [externalPage, numPages, readingMode]);

  // Restore scroll position synchronously BEFORE browser paint (no flash of Page 1)
  useLayoutEffect(() => {
    const modeJustBecameScrolled =
      prevReadingModeRef.current !== "scrolled" && readingMode === "scrolled";
    prevReadingModeRef.current = readingMode;

    if (loading || numPages <= 0 || readingMode !== "scrolled") {
      if (!loading && readingMode !== "scrolled") {
        setRestoringScroll(false);
      }
      return;
    }

    if (!restoredScrollRef.current) {
      restoredScrollRef.current = true;
      const targetPage = Math.max(1, Math.min(initialPageRef.current, numPages));
      if (targetPage > 1) {
        const el = document.getElementById(`pdf-page-anchor-${targetPage}`);
        if (typeof el?.scrollIntoView === "function") {
          el.scrollIntoView({ behavior: "auto", block: "start" });
        }
      }
      setRestoringScroll(false);
    } else if (modeJustBecameScrolled && currentPage > 1) {
      const el = document.getElementById(`pdf-page-anchor-${Math.min(currentPage, numPages)}`);
      if (typeof el?.scrollIntoView === "function") {
        el.scrollIntoView({ behavior: "auto", block: "start" });
      }
      setRestoringScroll(false);
    }
  }, [loading, numPages, readingMode, currentPage]);

  useEffect(() => {
    let cancelled = false;
    let loadingTask: ReturnType<typeof getDocument> | null = null;
    restoredScrollRef.current = false;
    setRestoringScroll(initialPageRef.current > 1);
    setLoading(true);
    setError(null);

    (async () => {
      try {
        const res = await fetch(fileUrl, { credentials: "include" });
        if (!res.ok) throw new Error(`無法載入 PDF 檔案 (${res.status})`);
        const data = await res.arrayBuffer();
        loadingTask = getDocument({ data });
        const doc = await loadingTask.promise;
        if (cancelled) {
          await loadingTask.destroy();
          return;
        }

        const safeInitialPage = Math.max(1, Math.min(initialPageRef.current, doc.numPages));
        setCurrentPage(safeInitialPage);
        setVisibleCenterPage(safeInitialPage);

        // Detect whether PDF has selectable text layer & measure base page dimensions for zero-flash layout
        let pageHasText = false;
        let measuredSize: { width: number; height: number } | null = null;
        try {
          const firstPage = await doc.getPage(1);
          const baseVp = firstPage.getViewport({ scale: 1 });
          if (baseVp.width > 0 && baseVp.height > 0) {
            measuredSize = { width: baseVp.width, height: baseVp.height };
          }
          const content = await firstPage.getTextContent();
          pageHasText = content.items.some((item) => "str" in item && item.str.trim().length > 0);
        } catch {
          pageHasText = false;
        }

        // Build real PDF outline or page-based TOC (never fallback to demo chapters)
        let chapters: BookChapterContent[] = [];
        try {
          const outline = await doc.getOutline();
          if (outline && outline.length > 0) {
            chapters = outline.map((entry, idx) => ({
              id: `pdf-page-${idx + 1}`,
              title: entry.title || `第 ${idx + 1} 節`,
              text: "",
            }));
          }
        } catch {
          // Ignore outline parse errors and build page-based TOC
        }

        if (chapters.length === 0) {
          chapters = Array.from({ length: doc.numPages }, (_, i) => ({
            id: `pdf-page-${i + 1}`,
            title: `第 ${i + 1} 頁`,
            text: "",
          }));
        }

        if (!cancelled) {
          setPdfDoc(doc);
          setNumPages(doc.numPages);
          setBasePageSize(measuredSize);
          setHasTextLayer(pageHasText);
          onDocumentLoaded?.({ numPages: doc.numPages, chapters, hasTextLayer: pageHasText });
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "PDF 載入失敗");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      void loadingTask?.destroy();
    };
  }, [fileUrl, onDocumentLoaded]);

  useEffect(() => {
    setPageInput(String(currentPage));
  }, [currentPage]);

  if (loading) {
    return (
      <div
        data-testid="pdf-loading"
        className="py-12 text-center text-sm"
        style={{ color: "var(--text-secondary)" }}
      >
        正在載入 PDF 內容...
      </div>
    );
  }

  if (error || !pdfDoc) {
    return (
      <div
        data-testid="pdf-error"
        className="p-6 border text-sm"
        style={{
          borderColor: "var(--border-subtle)",
          borderRadius: "var(--radius-md)",
          color: "var(--status-danger)",
        }}
      >
        {error ?? "無法渲染此 PDF 檔案"}
      </div>
    );
  }

  const allPages =
    readingMode === "scrolled" ? Array.from({ length: numPages }, (_, i) => i + 1) : [currentPage];

  const activeCanvasPages = new Set(
    readingMode === "scrolled"
      ? getVirtualizedPageWindow(visibleCenterPage, numPages, 2)
      : [currentPage],
  );

  const handleJumpSubmit = (e: FormEvent) => {
    e.preventDefault();
    const parsed = Number.parseInt(pageInput, 10);
    if (!Number.isFinite(parsed) || numPages <= 0) return;
    const target = Math.max(1, Math.min(numPages, parsed));
    setCurrentPage(target);
    setVisibleCenterPage(target);
    setPageInput(String(target));
    onPageChange?.(target, numPages);
    if (readingMode === "scrolled") {
      window.setTimeout(() => {
        const el = document.getElementById(`pdf-page-anchor-${target}`);
        if (typeof el?.scrollIntoView === "function") {
          el.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      }, 30);
    }
  };

  const handleFitWidth = () => {
    if (!containerRef.current || !basePageSize || basePageSize.width <= 0) return;
    const available = Math.max(240, containerRef.current.clientWidth - 30);
    const raw = available / basePageSize.width;
    const next = Math.max(0.6, Math.min(2.5, Math.round(raw * 20) / 20));
    setScale(next);
  };

  return (
    <div
      ref={containerRef}
      data-testid="pdf-reader-canvas"
      className="flex flex-col items-center gap-4 w-full"
    >
      <div
        className="flex flex-wrap items-center justify-between gap-3 w-full px-3 py-2 border text-xs"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
          borderRadius: "var(--radius-sm)",
          fontFamily: "var(--font-ui)",
        }}
      >
        <span>
          PDF 共 {numPages} 頁{" "}
          {cropMode
            ? "· 拖曳畫面可框選區域截圖"
            : !hasTextLayer
              ? "· 掃描圖片版（按 S 框選截圖後可一鍵 AI OCR 轉文字）"
              : ""}
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <form onSubmit={handleJumpSubmit} className="inline-flex items-center gap-1">
            <input
              type="number"
              aria-label="跳轉頁碼"
              min={1}
              max={Math.max(1, numPages)}
              value={pageInput}
              onChange={(e) => setPageInput(e.target.value)}
              className="w-12 px-1.5 py-0.5 text-center border focus:outline-none focus:ring-1 focus:ring-[var(--accent-primary)]"
              style={{
                borderRadius: "var(--radius-sm)",
                backgroundColor: "var(--bg-subtle)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            />
            <span style={{ color: "var(--text-muted)" }}>/ {numPages}</span>
            <button
              type="submit"
              className="px-2 py-0.5 border cursor-pointer"
              style={{ borderRadius: "var(--radius-sm)", borderColor: "var(--border-subtle)" }}
            >
              跳轉
            </button>
          </form>
          <button
            type="button"
            onClick={handleFitWidth}
            className="px-2 py-0.5 border cursor-pointer"
            style={{ borderRadius: "var(--radius-sm)", borderColor: "var(--border-subtle)" }}
          >
            符合寬度
          </button>
          <button
            type="button"
            onClick={() => setScale((s) => Math.max(0.6, Number((s - 0.2).toFixed(2))))}
            className="px-2 py-0.5 border cursor-pointer"
            style={{ borderRadius: "var(--radius-sm)", borderColor: "var(--border-subtle)" }}
          >
            −
          </button>
          <span>{Math.round(scale * 100)}%</span>
          <button
            type="button"
            onClick={() => setScale((s) => Math.min(2.5, Number((s + 0.2).toFixed(2))))}
            className="px-2 py-0.5 border cursor-pointer"
            style={{ borderRadius: "var(--radius-sm)", borderColor: "var(--border-subtle)" }}
          >
            +
          </button>
        </div>
      </div>

      <div
        className="flex flex-col items-center gap-6 w-full"
        style={{ visibility: restoringScroll ? "hidden" : "visible" }}
      >
        {allPages.map((pageNum) => {
          const estW = basePageSize ? Math.round(basePageSize.width * scale) : undefined;
          const estH = basePageSize ? Math.round(basePageSize.height * scale) : undefined;
          if (!activeCanvasPages.has(pageNum)) {
            return (
              <div
                key={pageNum}
                id={`pdf-page-anchor-${pageNum}`}
                data-page-number={pageNum}
                data-testid={`pdf-page-placeholder-${pageNum}`}
                className="flex items-center justify-center border text-xs"
                style={{
                  borderColor: "var(--border-subtle)",
                  backgroundColor: "var(--bg-surface)",
                  color: "var(--text-muted)",
                  minWidth: estW ? `${estW}px` : "320px",
                  minHeight: estH ? `${estH}px` : "480px",
                }}
              >
                第 {pageNum} 頁
              </div>
            );
          }
          return (
            <div key={pageNum} data-page-number={pageNum} className="inline-block">
              <PdfPageCanvas
                pdfDoc={pdfDoc}
                pageNumber={pageNum}
                scale={scale}
                cropMode={cropMode}
                estimatedWidth={estW}
                estimatedHeight={estH}
                onCaptureCrop={onCaptureCrop}
                onTextSelection={onTextSelection}
              />
            </div>
          );
        })}
      </div>

      {readingMode === "paginated" && numPages > 1 && (
        <footer
          className="w-full pt-4 border-t flex items-center justify-between text-xs"
          style={{
            borderColor: "var(--border-subtle)",
            fontFamily: "var(--font-ui)",
            color: "var(--text-secondary)",
          }}
        >
          <button
            type="button"
            disabled={currentPage <= 1}
            onClick={() => {
              const next = Math.max(1, currentPage - 1);
              setCurrentPage(next);
              onPageChange?.(next, numPages);
            }}
            className="px-3 py-1.5 border cursor-pointer disabled:opacity-40"
            style={{ borderRadius: "var(--radius-sm)", borderColor: "var(--border-subtle)" }}
          >
            ← 上一頁
          </button>
          <span data-testid="pdf-page-indicator">
            {currentPage} / {numPages}
          </span>
          <button
            type="button"
            disabled={currentPage >= numPages}
            onClick={() => {
              const next = Math.min(numPages, currentPage + 1);
              setCurrentPage(next);
              onPageChange?.(next, numPages);
            }}
            className="px-3 py-1.5 border cursor-pointer disabled:opacity-40"
            style={{ borderRadius: "var(--radius-sm)", borderColor: "var(--border-subtle)" }}
          >
            下一頁 →
          </button>
        </footer>
      )}
    </div>
  );
}
