import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DEFAULT_HIGHLIGHT_PALETTE } from "@siftleaf/shared";
import { GlobalNotesView, type GlobalNoteItem } from "./GlobalNotesView";

const SAMPLE_NOTES: GlobalNoteItem[] = [
  {
    id: "n1",
    bookId: "b1",
    bookTitle: "Quantitative Trading",
    bookFormat: "pdf",
    type: "highlight",
    colorKey: "yellow",
    chapterTitle: "Chapter 1",
    location: "page:12",
    textQuote: "Half-Kelly sizing balances compounding and drawdown.",
    noteMarkdown: "Apply to momentum portfolio",
    createdAt: "2026-12-11T00:00:00.000Z",
  },
  {
    id: "n2",
    bookId: "b2",
    bookTitle: "Deep Work",
    bookFormat: "epub",
    type: "highlight",
    colorKey: "blue",
    chapterTitle: "Rule 1",
    location: "chapter:epub-ch-2",
    textQuote: "Deliberate focus compounds skill acquisition.",
    noteMarkdown: "Schedule 90-min blocks",
    createdAt: "2026-12-11T01:00:00.000Z",
  },
];

describe("GlobalNotesView", () => {
  it("filters cross-book annotations by keyword and semantic color, and jumps directly to book location", () => {
    const onJumpToNote = vi.fn();

    render(
      <GlobalNotesView
        notes={SAMPLE_NOTES}
        palette={DEFAULT_HIGHLIGHT_PALETTE}
        onJumpToNote={onJumpToNote}
      />,
    );

    expect(screen.getByText("Quantitative Trading")).toBeInTheDocument();
    expect(screen.getByText("Deep Work")).toBeInTheDocument();

    // Filter by keyword
    fireEvent.change(screen.getByLabelText("搜尋全域筆記"), {
      target: { value: "momentum" },
    });
    expect(screen.getByText("Quantitative Trading")).toBeInTheDocument();
    expect(screen.queryByText("Deep Work")).not.toBeInTheDocument();

    // Clear search and filter by blue color
    fireEvent.change(screen.getByLabelText("搜尋全域筆記"), {
      target: { value: "" },
    });
    fireEvent.click(screen.getByRole("button", { name: /行動清單/ }));
    expect(screen.queryByText("Quantitative Trading")).not.toBeInTheDocument();
    expect(screen.getByText("Deep Work")).toBeInTheDocument();

    // Jump directly to book & chapter location
    fireEvent.click(screen.getByRole("button", { name: "前往閱讀" }));
    expect(onJumpToNote).toHaveBeenCalledWith("b2", "chapter:epub-ch-2");
  });
});
