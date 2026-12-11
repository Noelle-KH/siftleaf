import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { BookSummaryEditor } from "./BookSummaryEditor";

describe("BookSummaryEditor", () => {
  it("syncs area and summary state when switching to a different book", () => {
    const onSave = vi.fn();

    const { rerender } = render(
      <BookSummaryEditor
        initialArea="Finance & Trading"
        initialSummary="Book A summary"
        onSave={onSave}
      />,
    );

    expect(screen.getByLabelText("知識領域")).toHaveValue("Finance & Trading");
    expect(screen.getByLabelText("整書讀後總結")).toHaveValue("Book A summary");

    rerender(
      <BookSummaryEditor
        initialArea="AI & Engineering"
        initialSummary="Book B summary"
        onSave={onSave}
      />,
    );

    expect(screen.getByLabelText("知識領域")).toHaveValue("AI & Engineering");
    expect(screen.getByLabelText("整書讀後總結")).toHaveValue("Book B summary");

    fireEvent.click(screen.getByRole("button", { name: "儲存總結" }));
    expect(onSave).toHaveBeenCalledWith({
      area: "AI & Engineering",
      summaryMarkdown: "Book B summary",
    });
  });
});
