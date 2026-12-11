import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { convertPdfToTextChapters, PdfReaderCanvas } from "./PdfReaderCanvas";

const mockPageItems = vi.fn<() => Array<{ str?: string; transform?: number[] }>>();
let mockNumPages = 3;

vi.mock("pdfjs-dist", () => ({
  GlobalWorkerOptions: { workerSrc: "" },
  getDocument: vi.fn(() => ({
    promise: Promise.resolve({
      get numPages() {
        return mockNumPages;
      },
      getPage: vi.fn(async () => ({
        getViewport: () => ({ width: 600, height: 800 }),
        render: () => ({ promise: Promise.resolve(), cancel: vi.fn() }),
        getTextContent: async () => ({ items: mockPageItems() }),
      })),
      getOutline: async () => null,
    }),
    destroy: vi.fn(async () => {}),
  })),
}));

describe("PdfReaderCanvas & convertPdfToTextChapters", () => {
  beforeEach(() => {
    mockNumPages = 3;
    mockPageItems.mockReturnValue([]);
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      drawImage: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue(
      "data:image/png;base64,AAAA",
    );
  });

  it("does not re-fetch or reload PDF document when initialPage prop changes during continuous scroll", async () => {
    const fetchMock = vi.fn<(input?: unknown) => Promise<unknown>>(async () => ({
      ok: true,
      status: 200,
      arrayBuffer: async () => new ArrayBuffer(8),
    }));
    vi.stubGlobal("fetch", fetchMock);

    const { rerender } = render(
      <PdfReaderCanvas
        fileUrl="/api/books/book-1/file"
        readingMode="scrolled"
        cropMode={false}
        initialPage={2}
      />,
    );

    await waitFor(() => {
      expect(screen.getByTestId("pdf-reader-canvas")).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Simulate user scrolling in continuous mode -> App updates book.lastLocation -> initialPage changes to 3
    rerender(
      <PdfReaderCanvas
        fileUrl="/api/books/book-1/file"
        readingMode="scrolled"
        cropMode={false}
        initialPage={3}
      />,
    );

    expect(screen.getByTestId("pdf-reader-canvas")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    vi.unstubAllGlobals();
  });

  it("supports paginated navigation, zoom controls, and onDocumentLoaded callback", async () => {
    const fetchMock = vi.fn<(input?: unknown) => Promise<unknown>>(async () => ({
      ok: true,
      status: 200,
      arrayBuffer: async () => new ArrayBuffer(8),
    }));
    vi.stubGlobal("fetch", fetchMock);

    const onDocumentLoaded = vi.fn();
    const onPageChange = vi.fn();

    render(
      <PdfReaderCanvas
        fileUrl="/api/books/book-2/file"
        readingMode="paginated"
        cropMode={false}
        initialPage={1}
        onDocumentLoaded={onDocumentLoaded}
        onPageChange={onPageChange}
      />,
    );

    await waitFor(() => {
      expect(screen.getByTestId("pdf-page-indicator")).toHaveTextContent("1 / 3");
    });
    expect(onDocumentLoaded).toHaveBeenCalledWith(
      expect.objectContaining({ numPages: 3, hasTextLayer: false }),
    );

    fireEvent.click(screen.getByRole("button", { name: "+" }));
    expect(screen.getByText("145%")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "−" }));
    expect(screen.getByText("125%")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /下一頁/i }));
    expect(screen.getByTestId("pdf-page-indicator")).toHaveTextContent("2 / 3");
    expect(onPageChange).toHaveBeenCalledWith(2, 3);

    fireEvent.click(screen.getByRole("button", { name: /上一頁/i }));
    expect(screen.getByTestId("pdf-page-indicator")).toHaveTextContent("1 / 3");

    vi.unstubAllGlobals();
  });

  it("reconstructs structured paragraphs from embedded PDF text items and falls back to AI OCR for image pages", async () => {
    mockPageItems.mockReturnValue([
      { str: "第一章 專注閱讀", transform: [14, 0, 0, 14, 50, 700] },
      { str: "這是第一段中文內容", transform: [12, 0, 0, 12, 50, 660] },
      { str: "接續同一段落。", transform: [12, 0, 0, 12, 50, 646] },
      { str: "Second English", transform: [12, 0, 0, 12, 50, 600] },
      { str: "paragraph here.", transform: [12, 0, 0, 12, 140, 600] },
    ]);

    const fetchMock = vi.fn<(input?: unknown) => Promise<unknown>>(async () => ({
      ok: true,
      status: 200,
      arrayBuffer: async () => new ArrayBuffer(8),
    }));
    vi.stubGlobal("fetch", fetchMock);

    const embedded = await convertPdfToTextChapters("/api/books/book-3/file", 1);
    expect(embedded.chapters).toHaveLength(1);
    expect(embedded.chapters[0]?.text).toContain("第一章 專注閱讀");
    expect(embedded.chapters[0]?.text).toContain("\n\n");
    expect(embedded.chapters[0]?.text).toContain("Second English paragraph here.");

    // Image-only page -> calls /api/ai/ocr-page
    mockPageItems.mockReturnValue([]);
    fetchMock.mockImplementation(async (input: unknown) => {
      if (String(input).includes("/api/ai/ocr-page")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ text: "OCR page text" }),
        };
      }
      return {
        ok: true,
        status: 200,
        arrayBuffer: async () => new ArrayBuffer(8),
      };
    });

    const ocrResult = await convertPdfToTextChapters("/api/books/book-3/file", 1);
    expect(ocrResult.chapters[0]?.text).toBe("OCR page text");

    // 422 AI_NOT_CONFIGURED -> returns needsApiKey: true
    fetchMock.mockImplementation(async (input: unknown) => {
      if (String(input).includes("/api/ai/ocr-page")) {
        return { ok: false, status: 422, json: async () => ({}) };
      }
      return {
        ok: true,
        status: 200,
        arrayBuffer: async () => new ArrayBuffer(8),
      };
    });
    const missingKeyResult = await convertPdfToTextChapters("/api/books/book-3/file", 1);
    expect(missingKeyResult.needsApiKey).toBe(true);

    vi.unstubAllGlobals();
  });

  it("reserves page dimensions and scrolls directly to initialPage before paint without flashing page 1", async () => {
    const fetchMock = vi.fn<(input?: unknown) => Promise<unknown>>(async () => ({
      ok: true,
      status: 200,
      arrayBuffer: async () => new ArrayBuffer(8),
    }));
    vi.stubGlobal("fetch", fetchMock);

    const scrolledIds: string[] = [];
    Element.prototype.scrollIntoView = vi.fn(function (this: Element) {
      scrolledIds.push(this.id);
    });

    render(
      <PdfReaderCanvas
        fileUrl="/api/books/book-4/file"
        readingMode="scrolled"
        cropMode={false}
        initialPage={3}
      />,
    );

    await waitFor(() => {
      expect(screen.getByTestId("pdf-page-3")).toBeInTheDocument();
    });

    // Layout dimensions must be reserved immediately so scrollIntoView lands accurately
    const page1 = screen.getByTestId("pdf-page-1");
    expect(page1.style.minHeight).toBe("1000px"); // 800 * 1.25 scale

    // Must scroll immediately via useLayoutEffect (not delayed by 150ms setTimeout)
    expect(scrolledIds).toContain("pdf-page-anchor-3");

    vi.unstubAllGlobals();
  });

  it("supports page jump input, Fit Width scaling, and text-layer selection callback", async () => {
    mockPageItems.mockReturnValue([
      { str: "Selectable PDF insight", transform: [12, 0, 0, 12, 40, 700] },
    ]);
    const fetchMock = vi.fn<(input?: unknown) => Promise<unknown>>(async () => ({
      ok: true,
      status: 200,
      arrayBuffer: async () => new ArrayBuffer(8),
    }));
    vi.stubGlobal("fetch", fetchMock);

    const onPageChange = vi.fn();
    const onTextSelection = vi.fn();

    render(
      <PdfReaderCanvas
        fileUrl="/api/books/book-5/file"
        readingMode="paginated"
        cropMode={false}
        initialPage={1}
        onPageChange={onPageChange}
        onTextSelection={onTextSelection}
      />,
    );

    await waitFor(() => {
      expect(screen.getByTestId("pdf-text-layer-1")).toBeInTheDocument();
    });

    // Direct page jump via input
    const jumpInput = screen.getByLabelText("跳轉頁碼");
    fireEvent.change(jumpInput, { target: { value: "3" } });
    fireEvent.submit(jumpInput.closest("form")!);
    expect(screen.getByTestId("pdf-page-indicator")).toHaveTextContent("3 / 3");
    expect(onPageChange).toHaveBeenCalledWith(3, 3);

    // Fit Width button exists and updates scale
    const canvasWrapper = screen.getByTestId("pdf-reader-canvas");
    vi.spyOn(canvasWrapper, "clientWidth", "get").mockReturnValue(750);
    fireEvent.click(screen.getByRole("button", { name: "符合寬度" }));
    expect(screen.getByText("120%")).toBeInTheDocument();

    // Selecting text on PDF text layer fires onTextSelection
    await waitFor(() => {
      expect(screen.getByTestId("pdf-text-layer-3")).toBeInTheDocument();
    });
    vi.spyOn(window, "getSelection").mockReturnValue({
      toString: () => "Selectable PDF insight",
      rangeCount: 0,
      removeAllRanges: vi.fn(),
    } as unknown as Selection);
    fireEvent.mouseUp(screen.getByTestId("pdf-text-layer-3"));
    expect(onTextSelection).toHaveBeenCalledWith(
      expect.objectContaining({
        pageNumber: 3,
        text: "Selectable PDF insight",
      }),
    );

    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("virtualizes long scrolled PDFs to only mount canvases within visible window +-2 pages", async () => {
    mockNumPages = 20;
    const fetchMock = vi.fn<(input?: unknown) => Promise<unknown>>(async () => ({
      ok: true,
      status: 200,
      arrayBuffer: async () => new ArrayBuffer(8),
    }));
    vi.stubGlobal("fetch", fetchMock);

    render(
      <PdfReaderCanvas
        fileUrl="/api/books/book-long/file"
        readingMode="scrolled"
        cropMode={false}
        initialPage={10}
      />,
    );

    await waitFor(() => {
      expect(screen.getByTestId("pdf-page-10")).toBeInTheDocument();
    });

    // Pages 8..12 are mounted with active canvases
    expect(screen.getByTestId("pdf-page-8").querySelector("canvas")).toBeInTheDocument();
    expect(screen.getByTestId("pdf-page-10").querySelector("canvas")).toBeInTheDocument();
    expect(screen.getByTestId("pdf-page-12").querySelector("canvas")).toBeInTheDocument();

    // Off-screen pages 1 and 20 are lightweight placeholders without canvases
    expect(screen.getByTestId("pdf-page-placeholder-1")).toBeInTheDocument();
    expect(screen.getByTestId("pdf-page-placeholder-1").querySelector("canvas")).toBeNull();
    expect(screen.getByTestId("pdf-page-placeholder-20")).toBeInTheDocument();
    expect(screen.getByTestId("pdf-page-placeholder-20").querySelector("canvas")).toBeNull();

    vi.unstubAllGlobals();
  });
});
