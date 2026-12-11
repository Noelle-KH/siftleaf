import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DEFAULT_HIGHLIGHT_PALETTE } from "@siftleaf/shared";
import { HighlightToolbar } from "./HighlightToolbar";
import { BookSummaryEditor } from "./BookSummaryEditor";

describe("HighlightToolbar & BookSummaryEditor", () => {
  it("renders custom semantic highlight names and triggers highlight / AI explain actions", () => {
    const onSelectColor = vi.fn();
    const onAskAi = vi.fn();

    const customPalette = DEFAULT_HIGHLIGHT_PALETTE.map((c) =>
      c.key === "yellow" ? { ...c, label: "核心策略" } : c,
    );

    render(
      <HighlightToolbar
        palette={customPalette}
        selectedText="Position sizing drives long-term survival."
        onSelectColor={onSelectColor}
        onAskAi={onAskAi}
      />,
    );

    const yellowBtn = screen.getByRole("button", { name: "核心策略" });
    fireEvent.click(yellowBtn);
    expect(onSelectColor).toHaveBeenCalledWith("yellow");

    fireEvent.click(screen.getByRole("button", { name: /AI 解釋/i }));
    expect(onAskAi).toHaveBeenCalledWith("explain", "Position sizing drives long-term survival.");

    fireEvent.click(screen.getByRole("button", { name: /翻譯/i }));
    expect(onAskAi).toHaveBeenCalledWith("translate", "Position sizing drives long-term survival.");

    fireEvent.click(screen.getByRole("button", { name: /提問/i }));
    const askInput = screen.getByLabelText("輸入自訂 AI 提問");
    fireEvent.change(askInput, { target: { value: "如何套用在台股？" } });
    fireEvent.submit(askInput.closest("form")!);
    expect(onAskAi).toHaveBeenCalledWith(
      "ask",
      "Position sizing drives long-term survival.",
      "如何套用在台股？",
    );
  });

  it("edits book area and Markdown summary and persists on save", () => {
    const onSave = vi.fn();
    render(
      <BookSummaryEditor
        initialArea="Finance & Trading"
        initialSummary="## Key Takeaways"
        onSave={onSave}
      />,
    );

    fireEvent.change(screen.getByLabelText("知識領域"), {
      target: { value: "AI & Dev" },
    });
    fireEvent.change(screen.getByLabelText("整書讀後總結"), {
      target: { value: "## Key Takeaways\n- Stay focused" },
    });
    fireEvent.click(screen.getByRole("button", { name: "儲存總結" }));

    expect(onSave).toHaveBeenCalledWith({
      area: "AI & Dev",
      summaryMarkdown: "## Key Takeaways\n- Stay focused",
    });
  });
});
