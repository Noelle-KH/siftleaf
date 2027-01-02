import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Book } from "@siftleaf/shared";
import { LibraryView } from "./LibraryView";

const SAMPLE_BOOKS: Book[] = [
  {
    id: "b1",
    title: "Quantitative Trading",
    author: "Ernest Chan",
    format: "pdf",
    status: "inbox",
    area: "Finance & Trading",
    tags: ["quant"],
    fileSizeBytes: 1024,
    totalPages: 200,
    progressPercent: 45,
    lastLocation: "page:90",
    summaryMarkdown: null,
    lastReadAt: "2026-12-09T00:00:00.000Z",
    createdAt: "2026-12-08T00:00:00.000Z",
  },
  {
    id: "b2",
    title: "Deep Work",
    author: "Cal Newport",
    format: "epub",
    status: "later",
    area: "Productivity",
    tags: ["focus"],
    fileSizeBytes: 2048,
    totalPages: null,
    progressPercent: 100,
    lastLocation: "cfi:1",
    summaryMarkdown: null,
    lastReadAt: "2026-12-09T00:00:00.000Z",
    createdAt: "2026-12-07T00:00:00.000Z",
  },
];

describe("LibraryView", () => {
  it("filters books by status tab and search query, and triggers status change / open", () => {
    const onOpenBook = vi.fn();
    const onChangeStatus = vi.fn();

    render(
      <LibraryView books={SAMPLE_BOOKS} onOpenBook={onOpenBook} onChangeStatus={onChangeStatus} />,
    );

    // Default tab is inbox
    expect(screen.getByText("Quantitative Trading")).toBeInTheDocument();
    expect(screen.queryByText("Deep Work")).not.toBeInTheDocument();

    // Move to Later via status select
    fireEvent.change(screen.getByLabelText("變更狀態 Quantitative Trading"), {
      target: { value: "later" },
    });
    expect(onChangeStatus).toHaveBeenCalledWith("b1", "later");

    // Open book
    fireEvent.click(screen.getByRole("button", { name: /Quantitative Trading/i }));
    expect(onOpenBook).toHaveBeenCalledWith("b1");

    // Switch to Later tab
    fireEvent.click(screen.getByRole("tab", { name: /Later/i }));
    expect(screen.getByText("Deep Work")).toBeInTheDocument();
  });

  it("supports All tab, sorting, progress bar, and two-step delete confirmation", () => {
    const onOpenBook = vi.fn();
    const onChangeStatus = vi.fn();
    const onDeleteBook = vi.fn();

    render(
      <LibraryView
        books={SAMPLE_BOOKS}
        onOpenBook={onOpenBook}
        onChangeStatus={onChangeStatus}
        onDeleteBook={onDeleteBook}
      />,
    );

    // Switch to All tab to see both books
    fireEvent.click(screen.getByRole("tab", { name: /全部/ }));
    expect(screen.getByText("Quantitative Trading")).toBeInTheDocument();
    expect(screen.getByText("Deep Work")).toBeInTheDocument();

    // Progress bars are rendered
    const bars = screen.getAllByRole("progressbar");
    expect(bars).toHaveLength(2);

    // Sort by title ascending -> Deep Work comes first
    fireEvent.change(screen.getByLabelText("排序方式"), { target: { value: "title" } });
    const items = screen.getAllByRole("listitem");
    expect(items[0]).toHaveTextContent("Deep Work");
    expect(items[1]).toHaveTextContent("Quantitative Trading");

    // Two-step delete confirmation inside more-actions menu prevents accidental deletion
    fireEvent.click(screen.getByRole("button", { name: "更多操作 Deep Work" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "刪除" }));
    expect(onDeleteBook).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "確認刪除" }));
    expect(onDeleteBook).toHaveBeenCalledWith("b2");
  });

  it("filters books by format and tag chips, and supports inline metadata/tags editing", () => {
    const onOpenBook = vi.fn();
    const onChangeStatus = vi.fn();
    const onEditBook = vi.fn();

    render(
      <LibraryView
        books={SAMPLE_BOOKS}
        onOpenBook={onOpenBook}
        onChangeStatus={onChangeStatus}
        onEditBook={onEditBook}
      />,
    );

    // Switch to All tab so both PDF (quant) and EPUB (focus) are visible
    fireEvent.click(screen.getByRole("tab", { name: /全部/ }));
    expect(screen.getByText("Quantitative Trading")).toBeInTheDocument();
    expect(screen.getByText("Deep Work")).toBeInTheDocument();

    // Filter by format: EPUB
    fireEvent.change(screen.getByLabelText("格式篩選"), { target: { value: "epub" } });
    expect(screen.queryByText("Quantitative Trading")).not.toBeInTheDocument();
    expect(screen.getByText("Deep Work")).toBeInTheDocument();

    // Reset format filter to all, then filter by tag chip "#quant"
    fireEvent.change(screen.getByLabelText("格式篩選"), { target: { value: "all" } });
    fireEvent.click(screen.getByRole("button", { name: "#quant" }));
    expect(screen.getByText("Quantitative Trading")).toBeInTheDocument();
    expect(screen.queryByText("Deep Work")).not.toBeInTheDocument();

    // Open inline edit via more-actions menu on Quantitative Trading
    fireEvent.click(screen.getByRole("button", { name: "更多操作 Quantitative Trading" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "編輯資訊" }));
    fireEvent.change(screen.getByLabelText("編輯書名"), {
      target: { value: "Quantitative Trading (2nd Ed)" },
    });
    fireEvent.change(screen.getByLabelText("編輯作者"), {
      target: { value: "Ernest P. Chan" },
    });
    fireEvent.change(screen.getByLabelText("編輯領域"), {
      target: { value: "Quant Finance" },
    });
    fireEvent.change(screen.getByLabelText("編輯標籤"), {
      target: { value: "quant, trading, backtest" },
    });

    fireEvent.click(screen.getByRole("button", { name: "儲存" }));
    expect(onEditBook).toHaveBeenCalledWith("b1", {
      title: "Quantitative Trading (2nd Ed)",
      author: "Ernest P. Chan",
      area: "Quant Finance",
      tags: ["quant", "trading", "backtest"],
    });
  });

  it("quick-picks preset Areas and Tags inside the inline book edit form", () => {
    const onEditBook = vi.fn();

    render(
      <LibraryView
        books={SAMPLE_BOOKS}
        onOpenBook={vi.fn()}
        onChangeStatus={vi.fn()}
        onEditBook={onEditBook}
        presetAreas={["Engineering", "Product"]}
        presetTags={["strategy", "notes"]}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "更多操作 Quantitative Trading" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "編輯資訊" }));
    fireEvent.click(screen.getByRole("button", { name: "套用領域 Product" }));
    fireEvent.click(screen.getByRole("button", { name: "切換標籤 strategy" }));
    fireEvent.click(screen.getByRole("button", { name: "儲存" }));

    expect(onEditBook).toHaveBeenCalledWith("b1", {
      title: "Quantitative Trading",
      author: "Ernest Chan",
      area: "Product",
      tags: ["quant", "strategy"],
    });
  });

  it("renders book cover thumbnail when hasCover is true and toggles between list and bookshelf grid view", () => {
    const booksWithCover = [
      { ...SAMPLE_BOOKS[0]!, hasCover: true },
      { ...SAMPLE_BOOKS[1]!, status: "inbox" as const, hasCover: false },
    ];

    render(<LibraryView books={booksWithCover} onOpenBook={vi.fn()} onChangeStatus={vi.fn()} />);

    const coverImg = screen.getByRole("img", { name: "Quantitative Trading 封面" });
    expect(coverImg).toHaveAttribute("src", expect.stringContaining("/api/books/b1/cover"));

    fireEvent.click(screen.getByRole("button", { name: "書架" }));
    expect(screen.getByTestId("library-grid")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Quantitative Trading 封面" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "清單" }));
    expect(screen.queryByTestId("library-grid")).not.toBeInTheDocument();
  });

  it("shows drop overlay on dragOver and forwards dropped files to onDropFiles", () => {
    const onDropFiles = vi.fn();
    render(
      <LibraryView
        books={SAMPLE_BOOKS}
        onOpenBook={vi.fn()}
        onChangeStatus={vi.fn()}
        onDropFiles={onDropFiles}
      />,
    );

    const section = screen.getByTestId("library-drop-section");
    const file1 = new File(["%PDF-1.7"], "A.pdf", { type: "application/pdf" });
    const file2 = new File(["PK\x03\x04"], "B.epub", { type: "application/epub+zip" });

    fireEvent.dragEnter(section, { dataTransfer: { types: ["Files"], files: [file1, file2] } });
    expect(screen.getByTestId("library-drop-overlay")).toBeInTheDocument();

    fireEvent.drop(section, { dataTransfer: { types: ["Files"], files: [file1, file2] } });
    expect(onDropFiles).toHaveBeenCalledWith([file1, file2]);
    expect(screen.queryByTestId("library-drop-overlay")).not.toBeInTheDocument();
  });

  it("pins starred books first, toggles star via onToggleStar, and filters with starred-only toggle", () => {
    const onToggleStar = vi.fn();
    const booksWithStar = [
      { ...SAMPLE_BOOKS[0]!, isStarred: false },
      {
        ...SAMPLE_BOOKS[0]!,
        id: "b3",
        title: "Alpha Starred",
        isStarred: true,
        lastReadAt: "2026-11-01T00:00:00.000Z",
      },
    ];

    render(
      <LibraryView
        books={booksWithStar}
        onOpenBook={vi.fn()}
        onChangeStatus={vi.fn()}
        onToggleStar={onToggleStar}
      />,
    );

    const listItems = screen.getAllByRole("listitem");
    expect(listItems[0]).toHaveTextContent("Alpha Starred");

    fireEvent.click(screen.getByRole("button", { name: "加入星號 Quantitative Trading" }));
    expect(onToggleStar).toHaveBeenCalledWith("b1", true);

    fireEvent.click(screen.getByRole("button", { name: "★ 僅看星號" }));
    expect(screen.getByText("Alpha Starred")).toBeInTheDocument();
    expect(screen.queryByText("Quantitative Trading")).not.toBeInTheDocument();
  });

  it("supports independent mark-completed and reset-progress actions in more-actions menu", () => {
    const onSetBookProgress = vi.fn();
    const books = [
      { ...SAMPLE_BOOKS[0]!, progressPercent: 45, lastLocation: "chapter:ch2" },
      {
        ...SAMPLE_BOOKS[1]!,
        id: "b-zero",
        title: "Unread Book",
        status: "inbox" as const,
        progressPercent: 0,
        lastLocation: null,
      },
      {
        ...SAMPLE_BOOKS[1]!,
        id: "b-done",
        title: "Finished Book",
        status: "inbox" as const,
        progressPercent: 100,
        lastLocation: "manual:completed",
      },
    ];

    render(
      <LibraryView
        books={books}
        onOpenBook={vi.fn()}
        onChangeStatus={vi.fn()}
        onSetBookProgress={onSetBookProgress}
      />,
    );

    // Mid-progress book (45%) has BOTH mark-completed and reset-progress independently
    fireEvent.click(screen.getByRole("button", { name: "更多操作 Quantitative Trading" }));
    expect(screen.getByRole("menuitem", { name: "標記已讀完" })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "重設進度" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("menuitem", { name: "重設進度" }));
    expect(onSetBookProgress).toHaveBeenCalledWith("b1", 0, "");

    fireEvent.click(screen.getByRole("button", { name: "更多操作 Quantitative Trading" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "標記已讀完" }));
    expect(onSetBookProgress).toHaveBeenCalledWith("b1", 100, "chapter:ch2");

    // 0% book shows only mark-completed
    fireEvent.click(screen.getByRole("button", { name: "更多操作 Unread Book" }));
    expect(screen.getByRole("menuitem", { name: "標記已讀完" })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "重設進度" })).not.toBeInTheDocument();

    // 100% book shows only reset-progress
    fireEvent.click(screen.getByRole("button", { name: "更多操作 Finished Book" }));
    expect(screen.queryByRole("menuitem", { name: "標記已讀完" })).not.toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "重設進度" })).toBeInTheDocument();
  });

  it("renders status select, star toggle, and more-actions menu cleanly in bookshelf grid view", () => {
    const onChangeStatus = vi.fn();
    const onSetBookProgress = vi.fn();
    render(
      <LibraryView
        books={[SAMPLE_BOOKS[0]!]}
        onOpenBook={vi.fn()}
        onChangeStatus={onChangeStatus}
        onToggleStar={vi.fn()}
        onSetBookProgress={onSetBookProgress}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "書架" }));
    fireEvent.change(screen.getByLabelText("變更狀態 Quantitative Trading"), {
      target: { value: "archive" },
    });
    expect(onChangeStatus).toHaveBeenCalledWith("b1", "archive");

    fireEvent.click(screen.getByRole("button", { name: "更多操作 Quantitative Trading" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "重設進度" }));
    expect(onSetBookProgress).toHaveBeenCalledWith("b1", 0, "");
  });
});
