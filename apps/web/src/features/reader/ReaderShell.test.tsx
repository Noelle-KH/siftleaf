import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ReaderShell } from "./ReaderShell";

const SAMPLE_CHAPTERS = [
  { id: "ch1", title: "Chapter 1: Focus", text: "Deep work requires uninterrupted focus blocks." },
  { id: "ch2", title: "Chapter 2: Systems", text: "Systems beat willpower in daily reading." },
];

describe("ReaderShell (Focus Mode, Shortcuts & Search)", () => {
  it("opens in Focus Mode with both sidebars collapsed by default", () => {
    render(<ReaderShell title="Deep Work" format="epub" chapters={SAMPLE_CHAPTERS} />);

    expect(screen.getByTestId("reader-shell")).toHaveAttribute("data-focus-mode", "true");
    expect(screen.queryByTestId("left-sidebar")).not.toBeInTheDocument();
    expect(screen.queryByTestId("right-sidebar")).not.toBeInTheDocument();
  });

  it("handles [, ], F, S, ? shortcuts and disables them when focus is inside an input or textarea", () => {
    render(<ReaderShell title="Charts" format="pdf" chapters={SAMPLE_CHAPTERS} />);

    // '[' toggles left sidebar
    fireEvent.keyDown(window, { key: "[" });
    expect(screen.getByTestId("left-sidebar")).toBeInTheDocument();

    // ']' toggles right sidebar
    fireEvent.keyDown(window, { key: "]" });
    expect(screen.getByTestId("right-sidebar")).toBeInTheDocument();

    // 'S' toggles PDF crop mode
    fireEvent.keyDown(window, { key: "s" });
    expect(screen.getByTestId("reader-shell")).toHaveAttribute("data-crop-mode", "true");

    // '?' toggles shortcut cheatsheet
    fireEvent.keyDown(window, { key: "?" });
    expect(screen.getByRole("dialog", { name: /快捷鍵速查表/i })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "?" });
    expect(screen.queryByRole("dialog", { name: /快捷鍵速查表/i })).not.toBeInTheDocument();

    // Focus inside search <input> -> single-key shortcuts MUST be ignored
    const searchInput = screen.getByLabelText("書內全文搜尋");
    searchInput.focus();
    fireEvent.keyDown(searchInput, { key: "[" });
    expect(screen.getByTestId("left-sidebar")).toBeInTheDocument(); // still open!
    fireEvent.keyDown(searchInput, { key: "f" });
    expect(screen.getByTestId("left-sidebar")).toBeInTheDocument();

    // 'F' outside input re-enters Focus Mode and collapses both sidebars
    searchInput.blur();
    fireEvent.keyDown(window, { key: "f" });
    expect(screen.getByTestId("reader-shell")).toHaveAttribute("data-focus-mode", "true");
    expect(screen.queryByTestId("left-sidebar")).not.toBeInTheDocument();
    expect(screen.queryByTestId("right-sidebar")).not.toBeInTheDocument();
  });

  it("supports EPUB paginated/scrolled mode switch while preserving current chapter and in-book search", () => {
    render(<ReaderShell title="Deep Work" format="epub" chapters={SAMPLE_CHAPTERS} />);

    // Open left sidebar and search for "willpower"
    fireEvent.keyDown(window, { key: "[" });
    const searchInput = screen.getByLabelText("書內全文搜尋");
    fireEvent.change(searchInput, { target: { value: "willpower" } });

    const hitButton = screen.getByRole("button", { name: /Chapter 2: Systems/i });
    fireEvent.click(hitButton);
    expect(screen.getByTestId("active-chapter")).toHaveTextContent("Chapter 2: Systems");

    // Toggle scrolled mode -> chapter preserved AND all chapters are visible in scroll view
    fireEvent.click(screen.getByRole("button", { name: /連續捲動/i }));
    expect(screen.getByTestId("reader-shell")).toHaveAttribute("data-reading-mode", "scrolled");
    expect(screen.getByTestId("chapter-article-ch1")).toBeInTheDocument();
    expect(screen.getByTestId("chapter-article-ch2")).toBeInTheDocument();
  });

  it("navigates to Chapter 2 via paginated button & keyboard, and pops up floating HighlightToolbar on text selection", () => {
    const onCreateHighlight = vi.fn();
    render(
      <ReaderShell
        title="Deep Work"
        format="epub"
        chapters={SAMPLE_CHAPTERS}
        onCreateHighlight={onCreateHighlight}
      />,
    );

    // Paginated next chapter via button
    expect(screen.getByTestId("chapter-indicator")).toHaveTextContent("1 / 2");
    fireEvent.click(screen.getByRole("button", { name: /下一章/i }));
    expect(screen.getByTestId("active-chapter")).toHaveTextContent("Chapter 2: Systems");
    expect(screen.getByTestId("chapter-indicator")).toHaveTextContent("2 / 2");

    // Previous chapter via ArrowLeft key
    fireEvent.keyDown(window, { key: "ArrowLeft" });
    expect(screen.getByTestId("active-chapter")).toHaveTextContent("Chapter 1: Focus");

    // Simulate text selection in reading canvas -> floating HighlightToolbar appears
    vi.spyOn(window, "getSelection").mockReturnValue({
      toString: () => "uninterrupted focus blocks",
      rangeCount: 0,
      removeAllRanges: vi.fn(),
    } as unknown as Selection);

    fireEvent.mouseUp(screen.getByTestId("chapter-article-ch1"));
    expect(screen.getByTestId("floating-highlight-toolbar")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "核心觀點" }));
    expect(onCreateHighlight).toHaveBeenCalledWith({
      colorKey: "yellow",
      textQuote: "uninterrupted focus blocks",
      chapterTitle: "Chapter 1: Focus",
      location: "chapter:ch1",
    });

    vi.restoreAllMocks();
  });

  it("does not re-trigger scrollIntoView when initialLocation updates during continuous scroll", () => {
    vi.useFakeTimers();
    const scrollIntoViewMock = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoViewMock;

    const pdfTextChapters = [
      { id: "pdf-text-1", title: "第 1 頁", text: "Page 1 content" },
      { id: "pdf-text-2", title: "第 2 頁", text: "Page 2 content" },
      { id: "pdf-text-3", title: "第 3 頁", text: "Page 3 content" },
    ];

    const { rerender } = render(
      <ReaderShell
        title="Scanned PDF"
        format="pdf"
        defaultReadingMode="scrolled"
        initialLocation="pdf-text:2"
        chapters={pdfTextChapters}
        pdfTextViewActive
      />,
    );

    vi.advanceTimersByTime(200);
    expect(scrollIntoViewMock).toHaveBeenCalledTimes(1);
    scrollIntoViewMock.mockClear();

    // Simulate App.tsx updating initialLocation as user scrolls to page 3
    rerender(
      <ReaderShell
        title="Scanned PDF"
        format="pdf"
        defaultReadingMode="scrolled"
        initialLocation="pdf-text:3"
        chapters={pdfTextChapters}
        pdfTextViewActive
      />,
    );

    vi.advanceTimersByTime(200);
    expect(scrollIntoViewMock).not.toHaveBeenCalled();

    vi.useRealTimers();
  });

  it("provides Aa appearance popover, reading progress bar, and Escape close for dialogs", () => {
    const onUpdateAppearance = vi.fn();
    render(
      <ReaderShell
        title="Deep Work"
        format="epub"
        chapters={SAMPLE_CHAPTERS}
        progressPercent={50}
        appearance={{
          theme: "light",
          fontFamily: "sans",
          fontSize: 18,
          lineHeight: 1.8,
        }}
        onUpdateAppearance={onUpdateAppearance}
      />,
    );

    // Progress bar reflects reading progress
    const progressBar = screen.getByTestId("reader-progress-bar");
    expect(progressBar).toHaveAttribute("aria-valuenow", "50");

    // Open Aa appearance popover and adjust theme, font, fontSize, lineHeight
    fireEvent.click(screen.getByRole("button", { name: "外觀設定" }));
    expect(screen.getByRole("dialog", { name: "閱讀外觀設定" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /暖紙/ }));
    expect(onUpdateAppearance).toHaveBeenCalledWith({ theme: "sepia" });

    fireEvent.click(screen.getByRole("button", { name: "明體" }));
    expect(onUpdateAppearance).toHaveBeenCalledWith({ fontFamily: "serif" });

    fireEvent.click(screen.getByRole("button", { name: "放大字級" }));
    expect(onUpdateAppearance).toHaveBeenCalledWith({ fontSize: 19 });

    fireEvent.click(screen.getByRole("button", { name: "增加行距" }));
    expect(onUpdateAppearance).toHaveBeenCalledWith({ lineHeight: 1.9 });

    // Escape closes Aa popover
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "閱讀外觀設定" })).not.toBeInTheDocument();

    // Escape closes shortcut cheatsheet
    fireEvent.keyDown(window, { key: "?" });
    expect(screen.getByRole("dialog", { name: /快捷鍵速查表/i })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: /快捷鍵速查表/i })).not.toBeInTheDocument();
  });

  it("renders structured semantic EPUB blocks, mobile drawer backdrop, and handles jumpToChapterId", () => {
    const richChapters = [
      {
        id: "ch1",
        title: "Chapter 1",
        text: "Subheading\n\nBody paragraph.\n\nQuoted wisdom\n\nItem 1",
        blocks: [
          { type: "heading" as const, level: 2 as const, text: "Subheading" },
          { type: "paragraph" as const, text: "Body paragraph." },
          { type: "blockquote" as const, text: "Quoted wisdom" },
          { type: "list" as const, ordered: false, items: ["Item 1", "Item 2"] },
        ],
      },
      {
        id: "ch2",
        title: "Chapter 2",
        text: "Second chapter content.",
      },
    ];

    const { rerender } = render(
      <ReaderShell title="Rich EPUB" format="epub" chapters={richChapters} />,
    );

    expect(screen.getByRole("heading", { level: 2, name: "Subheading" })).toBeInTheDocument();
    expect(screen.getByText("Quoted wisdom").closest("blockquote")).toBeInTheDocument();
    expect(screen.getByText("Item 1").closest("li")).toBeInTheDocument();

    // Open left sidebar -> mobile backdrop appears and clicking it closes sidebars
    fireEvent.keyDown(window, { key: "[" });
    const backdrop = screen.getByTestId("mobile-sidebar-backdrop");
    expect(backdrop).toBeInTheDocument();
    fireEvent.click(backdrop);
    expect(screen.queryByTestId("left-sidebar")).not.toBeInTheDocument();

    // External jumpToChapterId switches directly to Chapter 2
    rerender(
      <ReaderShell
        title="Rich EPUB"
        format="epub"
        chapters={richChapters}
        jumpToChapter={{ id: "ch2", seq: 1 }}
      />,
    );
    expect(screen.getByTestId("active-chapter")).toHaveTextContent("Chapter 2");
  });

  it("clamps floating HighlightToolbar within viewport bounds when selecting text near the right edge", () => {
    Object.defineProperty(window, "innerWidth", { value: 1024, configurable: true });
    Object.defineProperty(window, "innerHeight", { value: 768, configurable: true });

    render(<ReaderShell title="Deep Work" format="epub" chapters={SAMPLE_CHAPTERS} />);

    vi.spyOn(window, "getSelection").mockReturnValue({
      toString: () => "e taking.",
      rangeCount: 1,
      getRangeAt: () => ({
        getBoundingClientRect: () => ({
          left: 960,
          right: 1010,
          top: 200,
          bottom: 220,
          width: 50,
          height: 20,
        }),
      }),
      removeAllRanges: vi.fn(),
    } as unknown as Selection);

    fireEvent.mouseUp(screen.getByTestId("chapter-article-ch1"));
    const floating = screen.getByTestId("floating-highlight-toolbar");
    const parsedLeft = Number.parseFloat(floating.style.left);
    // Must shift left from 960 so a ~320px toolbar does not overflow the 1024px viewport
    expect(parsedLeft).toBeLessThanOrEqual(1024 - 300);
    expect(parsedLeft).toBeGreaterThanOrEqual(12);

    // Clicking outside the floating toolbar (e.g. clearing selection in blank area) dismisses it
    fireEvent.mouseDown(screen.getByTestId("reader-scroll-container"));
    expect(screen.queryByTestId("floating-highlight-toolbar")).not.toBeInTheDocument();

    vi.restoreAllMocks();
  });

  it("renders EPUB inline runs and images, and opens quick-edit popover on clicking an existing highlight mark", () => {
    const onUpdateHighlight = vi.fn();
    const onDeleteHighlight = vi.fn();

    render(
      <ReaderShell
        title="Rich EPUB"
        format="epub"
        chapters={[
          {
            id: "ch-rich",
            title: "Rich Chapter",
            text: "Use bold and code here.",
            blocks: [
              {
                type: "paragraph",
                text: "Use bold and code here.",
                runs: [
                  { text: "Use " },
                  { text: "bold", bold: true },
                  { text: " and " },
                  { text: "code", code: true },
                  { text: " here." },
                ],
              },
              {
                type: "image",
                src: "blob:test-figure",
                alt: "Figure 1",
              },
            ],
          },
        ]}
        highlights={[
          {
            id: "ann-1",
            colorKey: "yellow",
            textQuote: "bold",
            noteMarkdown: "Existing note",
          },
        ]}
        onUpdateHighlight={onUpdateHighlight}
        onDeleteHighlight={onDeleteHighlight}
      />,
    );

    // Renders inline <strong>, <code>, and <img>
    expect(document.querySelector("strong")?.textContent).toBe("bold");
    expect(document.querySelector("code")?.textContent).toBe("code");
    const img = screen.getByRole("img", { name: "Figure 1" });
    expect(img).toHaveAttribute("src", "blob:test-figure");

    // Click existing <mark> -> opens quick-edit popover
    const mark = document.querySelector("mark[data-annotation-id='ann-1']");
    expect(mark).not.toBeNull();
    fireEvent.click(mark!);

    const popover = screen.getByTestId("mark-quick-popover");
    expect(popover).toBeInTheDocument();

    // Quick recolor
    const recolorBtns = screen.getAllByRole("button", { name: /改色為/i });
    fireEvent.click(recolorBtns[1]!);
    expect(onUpdateHighlight).toHaveBeenCalledWith("ann-1", { colorKey: "blue" });

    // Quick edit note & save
    fireEvent.change(screen.getByLabelText("快速編輯心得"), {
      target: { value: "Updated inline note" },
    });
    fireEvent.click(screen.getByRole("button", { name: "儲存心得" }));
    expect(onUpdateHighlight).toHaveBeenCalledWith("ann-1", {
      noteMarkdown: "Updated inline note",
    });

    // Re-open and delete
    fireEvent.click(mark!);
    fireEvent.click(screen.getByRole("button", { name: "刪除劃線" }));
    expect(onDeleteHighlight).toHaveBeenCalledWith("ann-1");
  });

  it("restores saved chapter when defaultReadingMode switches asynchronously to scrolled", () => {
    vi.useFakeTimers();
    const scrollIntoViewMock = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoViewMock;

    const { rerender } = render(
      <ReaderShell
        title="Deep Work"
        format="epub"
        defaultReadingMode="paginated"
        initialLocation="chapter:ch2"
        chapters={SAMPLE_CHAPTERS}
      />,
    );

    expect(screen.getByTestId("active-chapter")).toHaveTextContent("Chapter 2: Systems");
    expect(scrollIntoViewMock).not.toHaveBeenCalled();

    rerender(
      <ReaderShell
        title="Deep Work"
        format="epub"
        defaultReadingMode="scrolled"
        initialLocation="chapter:ch2"
        chapters={SAMPLE_CHAPTERS}
      />,
    );

    vi.advanceTimersByTime(200);
    expect(scrollIntoViewMock).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it("preserves current chapter by scrolling to it when manually toggling paginated to scrolled", () => {
    vi.useFakeTimers();
    const scrollIntoViewMock = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoViewMock;

    render(<ReaderShell title="Deep Work" format="epub" chapters={SAMPLE_CHAPTERS} />);

    fireEvent.click(screen.getByRole("button", { name: /下一章/i }));
    expect(screen.getByTestId("active-chapter")).toHaveTextContent("Chapter 2: Systems");
    scrollIntoViewMock.mockClear();

    fireEvent.click(screen.getByRole("button", { name: /連續捲動/i }));
    vi.advanceTimersByTime(200);
    expect(scrollIntoViewMock).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it("suppresses intermediate scroll progress updates after clicking a TOC item in scrolled mode", () => {
    vi.useFakeTimers();
    Element.prototype.scrollIntoView = vi.fn();
    const onProgressChange = vi.fn();

    render(
      <ReaderShell
        title="Deep Work"
        format="epub"
        defaultReadingMode="scrolled"
        chapters={SAMPLE_CHAPTERS}
        onProgressChange={onProgressChange}
      />,
    );

    fireEvent.keyDown(window, { key: "[" });
    const ch1El = screen.getByTestId("chapter-article-ch1");
    const ch2El = screen.getByTestId("chapter-article-ch2");
    vi.spyOn(ch1El, "getBoundingClientRect").mockReturnValue({ top: 0 } as DOMRect);
    vi.spyOn(ch2El, "getBoundingClientRect").mockReturnValue({ top: 500 } as DOMRect);

    fireEvent.click(screen.getByRole("button", { name: "Chapter 2: Systems" }));
    expect(onProgressChange).toHaveBeenCalledWith(53, "chapter:ch2");
    onProgressChange.mockClear();

    // Simulate scroll event fired during smooth scroll while Chapter 1 is still near the top
    fireEvent.scroll(screen.getByTestId("reader-scroll-container"));
    vi.advanceTimersByTime(400);

    expect(onProgressChange).not.toHaveBeenCalled();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("restores and saves intra-chapter scroll ratio in chapter:<id>@<ratio> format", () => {
    vi.useFakeTimers();
    const onProgressChange = vi.fn();

    render(
      <ReaderShell
        title="Deep Work"
        format="epub"
        defaultReadingMode="paginated"
        initialLocation="chapter:ch2@0.50"
        chapters={SAMPLE_CHAPTERS}
        onProgressChange={onProgressChange}
      />,
    );

    expect(screen.getByTestId("active-chapter")).toHaveTextContent("Chapter 2: Systems");

    // Navigate back to ch1 and simulate scrolling 50% down ch1 in paginated mode
    fireEvent.click(screen.getByRole("button", { name: /上一章/i }));
    vi.advanceTimersByTime(350);
    onProgressChange.mockClear();

    const container = screen.getByTestId("reader-scroll-container");
    Object.defineProperty(container, "scrollHeight", { value: 1000, configurable: true });
    Object.defineProperty(container, "clientHeight", { value: 400, configurable: true });
    Object.defineProperty(container, "scrollTop", {
      value: 300,
      writable: true,
      configurable: true,
    });

    fireEvent.scroll(container);
    vi.advanceTimersByTime(400);

    expect(onProgressChange).toHaveBeenCalledWith(27, "chapter:ch1@0.50");
    vi.useRealTimers();
  });

  it("weights progress by chapter text length so short front-matter stays near 1%", () => {
    const onProgressChange = vi.fn();
    const chapters = [
      ...Array.from({ length: 6 }, (_, i) => ({
        id: `front-${i}`,
        title: `前置 ${i + 1}`,
        text: "前".repeat(150),
        inToc: true,
      })),
      {
        id: "ch1",
        title: "第一章 正文",
        text: "正".repeat(50_000),
        inToc: true,
      },
    ];

    render(
      <ReaderShell
        title="反脆弱"
        format="epub"
        chapters={chapters}
        onProgressChange={onProgressChange}
      />,
    );

    fireEvent.keyDown(window, { key: "[" });
    fireEvent.click(screen.getByRole("button", { name: "前置 6" }));
    expect(onProgressChange).toHaveBeenCalledWith(1, "chapter:front-5");
  });

  it("filters sidebar TOC to inToc chapters, indents nested tocLevel items, and omits empty h1", () => {
    const hierarchicalChapters = [
      { id: "cover", title: "", text: "Cover page", inToc: false },
      { id: "part1", title: "第一冊 導讀", text: "Part 1 intro", inToc: true, tocLevel: 0 },
      { id: "ch1", title: "１ 達摩克里斯", text: "Chapter 1 body", inToc: true, tocLevel: 1 },
    ];

    render(<ReaderShell title="反脆弱" format="epub" chapters={hierarchicalChapters} />);

    // Active chapter is cover with empty title -> no empty <h1> rendered in canvas
    expect(screen.queryByTestId("active-chapter")).not.toBeInTheDocument();

    // Open left sidebar -> only inToc items appear (no cover), with nested indentation
    fireEvent.keyDown(window, { key: "[" });
    const sidebar = screen.getByTestId("left-sidebar");
    const tocButtons = Array.from(sidebar.querySelectorAll("ul button"));
    expect(tocButtons.map((b) => b.textContent)).toEqual(["第一冊 導讀", "１ 達摩克里斯"]);

    const partPad = Number.parseFloat((tocButtons[0] as HTMLElement).style.paddingLeft || "0");
    const ch1Pad = Number.parseFloat((tocButtons[1] as HTMLElement).style.paddingLeft || "0");
    expect(ch1Pad).toBeGreaterThan(partPad);

    // Clicking nested TOC item jumps to that chapter
    fireEvent.click(tocButtons[1]!);
    expect(screen.getByTestId("active-chapter")).toHaveTextContent("１ 達摩克里斯");
  });

  it("highlights across inline formatting runs, disambiguates paragraphs via prefix/suffix, and captures context on selection", () => {
    const onCreateHighlight = vi.fn();

    render(
      <ReaderShell
        title="Anchor Precision"
        format="epub"
        chapters={[
          {
            id: "ch1",
            title: "Precision",
            text: "Use bold and code here.\n\nAlways manage risk carefully.\n\nNever ignore risk when trading.",
            blocks: [
              {
                type: "paragraph",
                text: "Use bold and code here.",
                runs: [
                  { text: "Use " },
                  { text: "bold", bold: true },
                  { text: " and " },
                  { text: "code", code: true },
                  { text: " here." },
                ],
              },
              { type: "paragraph", text: "Always manage risk carefully." },
              { type: "paragraph", text: "Never ignore risk when trading." },
            ],
          },
        ]}
        highlights={[
          {
            id: "hl-cross",
            colorKey: "yellow",
            textQuote: "bold and code",
            textPrefix: "Use ",
            textSuffix: " here.",
          },
          {
            id: "hl-p2",
            colorKey: "blue",
            textQuote: "risk",
            textPrefix: "Never ignore ",
            textSuffix: " when trading.",
          },
        ]}
        onCreateHighlight={onCreateHighlight}
      />,
    );

    // Cross-run highlight preserves <strong> and <code> while wrapping each matched piece in <mark>
    const crossMarks = Array.from(document.querySelectorAll("mark[data-annotation-id='hl-cross']"));
    expect(crossMarks.map((m) => m.textContent).join("")).toBe("bold and code");
    expect(document.querySelector("strong")?.textContent).toBe("bold");
    expect(document.querySelector("code")?.textContent).toBe("code");

    // Prefix/suffix disambiguation highlights ONLY the second "risk" paragraph
    const p2Marks = Array.from(document.querySelectorAll("mark[data-annotation-id='hl-p2']"));
    expect(p2Marks).toHaveLength(1);
    expect(p2Marks[0]?.closest("p")?.textContent).toBe("Never ignore risk when trading.");

    // Real DOM Range selection captures textPrefix and textSuffix
    const targetPara = Array.from(document.querySelectorAll("p")).find((p) =>
      p.textContent?.includes("Always manage risk carefully."),
    )!;
    const textNode = targetPara.firstChild?.firstChild ?? targetPara.firstChild!;
    const range = document.createRange();
    const startIdx = (textNode.textContent ?? "").indexOf("risk");
    range.setStart(textNode, startIdx);
    range.setEnd(textNode, startIdx + 4);

    vi.spyOn(window, "getSelection").mockReturnValue({
      toString: () => "risk",
      rangeCount: 1,
      getRangeAt: () => range,
      removeAllRanges: vi.fn(),
    } as unknown as Selection);

    fireEvent.mouseUp(screen.getByTestId("chapter-article-ch1"));
    fireEvent.click(screen.getByRole("button", { name: "核心觀點" }));

    expect(onCreateHighlight).toHaveBeenCalledWith({
      colorKey: "yellow",
      textQuote: "risk",
      textPrefix: "Always manage ",
      textSuffix: " carefully.",
      chapterTitle: "Precision",
      location: "chapter:ch1",
    });

    vi.restoreAllMocks();
  });

  it("renders EPUB tables, estimated chapter reading time, and interactive footnote popover", () => {
    render(
      <ReaderShell
        title="Antifragile"
        format="epub"
        chapters={[
          {
            id: "ch-tbl",
            title: "Triad",
            text: "Fragile systems break1 under stress. Type Response Antifragile Gains",
            footnotes: { fn1: "See Nassim Taleb, Chapter 1." },
            blocks: [
              {
                type: "paragraph",
                text: "Fragile systems break1 under stress.",
                runs: [
                  { text: "Fragile systems break" },
                  { text: "1", footnoteId: "fn1" },
                  { text: " under stress." },
                ],
              },
              {
                type: "table",
                headers: ["Type", "Response"],
                rows: [["Antifragile", "Gains"]],
              },
            ],
          },
        ]}
      />,
    );

    expect(screen.getByTestId("chapter-reading-time")).toHaveTextContent("本書閱讀預計 1 分鐘");
    expect(screen.getByTestId("reader-hud")).toHaveTextContent("本書閱讀預計 1 分鐘");
    expect(screen.getByRole("columnheader", { name: "Type" })).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "Gains" })).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("footnote-ref-fn1"));
    const popover = screen.getByTestId("footnote-popover");
    expect(popover).toHaveTextContent("See Nassim Taleb, Chapter 1.");

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByTestId("footnote-popover")).not.toBeInTheDocument();
  });

  it("resets scrollTop to 0 when switching chapters in paginated mode and shows scroll-to-top button only after scrolling", () => {
    render(
      <ReaderShell
        title="Deep Work"
        format="epub"
        defaultReadingMode="paginated"
        chapters={SAMPLE_CHAPTERS}
      />,
    );

    // Scroll-to-top button is hidden at top
    expect(screen.queryByRole("button", { name: "回到頂端" })).not.toBeInTheDocument();

    const container = screen.getByTestId("reader-scroll-container");
    Object.defineProperty(container, "scrollTop", {
      value: 450,
      writable: true,
      configurable: true,
    });
    fireEvent.scroll(container);
    expect(screen.getByRole("button", { name: "回到頂端" })).toBeInTheDocument();

    // Switching to next chapter resets scrollTop to 0 and hides scroll-to-top button
    fireEvent.click(screen.getByRole("button", { name: /下一章/i }));
    expect(container.scrollTop).toBe(0);
    expect(screen.queryByRole("button", { name: "回到頂端" })).not.toBeInTheDocument();
  });

  it("jumps to target endnote chapter from footnote popover link", () => {
    render(
      <ReaderShell
        title="反脆弱"
        format="epub"
        chapters={[
          {
            id: "ch1",
            title: "第一章",
            text: "內文[1]",
            footnotes: { "notes#n1": "Cross-chapter note text" },
            footnoteTargets: { "notes#n1": "ch-notes" },
            blocks: [
              {
                type: "paragraph",
                text: "內文[1]",
                runs: [
                  { text: "內文" },
                  { text: "[1]", footnoteId: "notes#n1", footnoteChapterId: "ch-notes" },
                ],
              },
            ],
          },
          {
            id: "ch-notes",
            title: "注釋",
            text: "Cross-chapter note text",
            blocks: [{ type: "paragraph", text: "Cross-chapter note text", isFootnote: true }],
          },
        ]}
      />,
    );

    fireEvent.click(screen.getByTestId("footnote-ref-notes#n1"));
    expect(screen.getByTestId("footnote-popover")).toHaveTextContent("Cross-chapter note text");
    fireEvent.click(screen.getByRole("button", { name: /前往注釋處/ }));
    expect(screen.queryByTestId("footnote-popover")).not.toBeInTheDocument();
    expect(screen.getByTestId("active-chapter")).toHaveTextContent("注釋");
  });

  it("jumps directly to target <mark> with focus outline when jumpToChapter includes annotationId", () => {
    vi.useFakeTimers();
    const markScrollMock = vi.fn();

    const { rerender } = render(
      <ReaderShell
        title="Jump Test"
        format="epub"
        chapters={SAMPLE_CHAPTERS}
        highlights={[
          {
            id: "ann-jump",
            colorKey: "yellow",
            textQuote: "Systems beat willpower",
          },
        ]}
      />,
    );

    rerender(
      <ReaderShell
        title="Jump Test"
        format="epub"
        chapters={SAMPLE_CHAPTERS}
        highlights={[
          {
            id: "ann-jump",
            colorKey: "yellow",
            textQuote: "Systems beat willpower",
          },
        ]}
        jumpToChapter={{ id: "ch2", annotationId: "ann-jump", seq: 1 }}
      />,
    );

    expect(screen.getByTestId("active-chapter")).toHaveTextContent("Chapter 2: Systems");
    const targetMark = document.querySelector("mark[data-annotation-id='ann-jump']") as HTMLElement;
    expect(targetMark).not.toBeNull();
    targetMark.scrollIntoView = markScrollMock;

    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(markScrollMock).toHaveBeenCalledWith({ behavior: "smooth", block: "center" });
    expect(document.querySelector("mark[data-annotation-id='ann-jump']")).toHaveAttribute(
      "data-focused-annotation",
      "true",
    );

    vi.useRealTimers();
  });

  it("uses proportional em heading scale, rich Aa appearance controls, and bottom reading HUD", () => {
    const onUpdateAppearance = vi.fn();
    render(
      <ReaderShell
        title="Typography"
        format="epub"
        progressPercent={42}
        chapters={[
          {
            id: "ch1",
            title: "Chapter 1",
            text: "Subheading body text",
            blocks: [
              { type: "heading", level: 2, text: "Section Two" },
              { type: "heading", level: 3, text: "Sub Three" },
              { type: "paragraph", text: "Body paragraph content." },
            ],
          },
        ]}
        appearance={{
          theme: "light",
          accentColor: "blue",
          fontFamily: "sans",
          fontSize: 20,
          lineHeight: 1.8,
        }}
        onUpdateAppearance={onUpdateAppearance}
      />,
    );

    // Proportional em headings instead of fixed rem
    expect(screen.getByTestId("active-chapter").className).toContain("text-[1.55em]");
    expect(screen.getByRole("heading", { level: 2, name: "Section Two" }).className).toContain(
      "text-[1.28em]",
    );
    expect(screen.getByRole("heading", { level: 3, name: "Sub Three" }).className).toContain(
      "text-[1.12em]",
    );

    // Bottom reading HUD
    const hud = screen.getByTestId("reader-hud");
    expect(hud).toHaveTextContent("Chapter 1");
    expect(hud).toHaveTextContent("42%");

    // Rich Aa controls
    fireEvent.click(screen.getByRole("button", { name: "外觀設定" }));
    fireEvent.click(screen.getByRole("button", { name: "強調色 暖琥珀" }));
    expect(onUpdateAppearance).toHaveBeenCalledWith({ accentColor: "amber" });

    fireEvent.click(screen.getByRole("button", { name: "左右對齊" }));
    fireEvent.click(screen.getByRole("button", { name: "寬" }));
    const column = screen.getByTestId("reader-content-column");
    expect(column.style.textAlign).toBe("justify");
    expect(column.style.maxWidth).toBe("80ch");
  });

  it("renders Aa appearance popover section labels as block elements inside flex-col groups", () => {
    render(
      <ReaderShell
        title="Spacing Check"
        format="epub"
        chapters={SAMPLE_CHAPTERS}
        appearance={{
          theme: "light",
          accentColor: "sage",
          fontFamily: "sans",
          fontSize: 18,
          lineHeight: 1.8,
        }}
        onUpdateAppearance={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "外觀設定" }));
    const dialog = screen.getByRole("dialog", { name: "閱讀外觀設定" });
    expect(dialog).toHaveClass("flex", "flex-col");

    const accentLabel = screen.getByText("強調色");
    const themeLabel = screen.getByText("主題");
    const alignLabel = screen.getByText("對齊");
    const letterSpacingLabel = screen.getByText("字距");
    expect(accentLabel).toHaveClass("block");
    expect(themeLabel).toHaveClass("block");
    expect(alignLabel).toHaveClass("block");
    expect(letterSpacingLabel).toHaveClass("block");
    expect(accentLabel.parentElement).toHaveClass("flex", "flex-col");
    expect(themeLabel.parentElement).toHaveClass("flex", "flex-col");
    expect(alignLabel.parentElement).toHaveClass("flex", "flex-col");
    expect(letterSpacingLabel.parentElement).toHaveClass("flex", "flex-col");
    expect(alignLabel.parentElement?.parentElement).toBe(dialog);
    expect(letterSpacingLabel.parentElement?.parentElement).toBe(dialog);
    expect(screen.getByRole("button", { name: "左右對齊" })).toHaveClass("whitespace-nowrap");
    expect(screen.getByRole("button", { name: "跟隨系統" })).toBeInTheDocument();
  });

  it("scrolls reading canvas vertically with ArrowDown, ArrowUp, PageDown, PageUp, and Space unless an input is focused", () => {
    render(<ReaderShell title="Scroll Test" format="epub" chapters={SAMPLE_CHAPTERS} />);

    const main = screen.getByRole("main");
    const scrollBySpy = vi.fn(({ top }: { top?: number }) => {
      main.scrollTop += top ?? 0;
    });
    main.scrollBy = scrollBySpy as unknown as typeof main.scrollBy;

    fireEvent.keyDown(window, { key: "ArrowDown" });
    expect(scrollBySpy).toHaveBeenLastCalledWith({ top: 120, behavior: "auto" });

    fireEvent.keyDown(window, { key: "ArrowUp" });
    expect(scrollBySpy).toHaveBeenLastCalledWith({ top: -120, behavior: "auto" });

    fireEvent.keyDown(window, { key: "PageDown" });
    expect(scrollBySpy).toHaveBeenLastCalledWith({ top: 510, behavior: "smooth" });

    fireEvent.keyDown(window, { key: "PageUp" });
    expect(scrollBySpy).toHaveBeenLastCalledWith({ top: -510, behavior: "smooth" });

    fireEvent.keyDown(window, { key: " " });
    expect(scrollBySpy).toHaveBeenLastCalledWith({ top: 510, behavior: "smooth" });

    fireEvent.keyDown(window, { key: " ", shiftKey: true });
    expect(scrollBySpy).toHaveBeenLastCalledWith({ top: -510, behavior: "smooth" });

    // Disabled inside input
    scrollBySpy.mockClear();
    fireEvent.keyDown(window, { key: "[" });
    const searchInput = screen.getByLabelText("書內全文搜尋");
    searchInput.focus();
    fireEvent.keyDown(searchInput, { key: "ArrowDown" });
    expect(scrollBySpy).not.toHaveBeenCalled();

    // Cheatsheet documents vertical scroll keys
    searchInput.blur();
    fireEvent.keyDown(window, { key: "?" });
    const cheatsheet = screen.getByRole("dialog", { name: /快捷鍵速查表/i });
    expect(cheatsheet).toHaveTextContent("↑ / ↓");
    expect(cheatsheet).toHaveTextContent("Space / PageDown / PageUp");
  });
});
