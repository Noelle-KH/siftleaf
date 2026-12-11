import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DEFAULT_HIGHLIGHT_PALETTE } from "@siftleaf/shared";
import { ObsidianExportModal } from "./ObsidianExportModal";

describe("ObsidianExportModal", () => {
  it("switches between Mode A (book note) and Mode B (atomic cards) with live preview and export trigger", () => {
    const onExport = vi.fn();

    render(
      <ObsidianExportModal
        bookTitle="Quantitative Trading"
        author="Ernest Chan"
        area="Finance & Trading"
        tags={["quant"]}
        progressPercent={90}
        summaryMarkdown="Focus on risk-adjusted returns."
        palette={DEFAULT_HIGHLIGHT_PALETTE}
        annotations={[
          {
            id: "a1",
            type: "highlight",
            colorKey: "yellow",
            chapterTitle: "Chapter 1",
            textQuote: "Never over-leverage.",
            noteMarkdown: "Apply Half-Kelly",
            imageRelativePath: null,
          },
        ]}
        atomicCards={[
          {
            title: "Half-Kelly Sizing",
            tags: ["risk"],
            coreInsight: "Balances growth and drawdown.",
            relatedLinks: ["[[Finance & Trading]]"],
            source: "Quantitative Trading",
          },
        ]}
        onExport={onExport}
      />,
    );

    // Default Mode A live preview shows YAML + chapter grouping
    const preview = screen.getByTestId("obsidian-live-preview");
    expect(preview.textContent).toContain("領域：[[Finance & Trading]]");
    expect(preview.textContent).toContain("### Chapter 1");

    // Switch grouping to color -> live preview updates immediately
    fireEvent.click(screen.getByRole("button", { name: "依螢光筆語意" }));
    expect(preview.textContent).toContain("### 核心觀點");

    // Trigger Mode A export
    fireEvent.click(screen.getByRole("button", { name: "匯出下載" }));
    expect(onExport).toHaveBeenCalledWith({ mode: "book_note", groupBy: "color" });

    // Switch to Mode B (atomic cards)
    fireEvent.click(screen.getByRole("tab", { name: /形態 B/i }));
    expect(preview.textContent).toContain("# Half-Kelly Sizing");
    expect(preview.textContent).toContain("## 核心觀點");

    fireEvent.click(screen.getByRole("button", { name: "匯出下載" }));
    expect(onExport).toHaveBeenLastCalledWith({
      mode: "atomic_card",
      cards: [
        {
          title: "Half-Kelly Sizing",
          tags: ["risk"],
          coreInsight: "Balances growth and drawdown.",
          relatedLinks: ["[[Finance & Trading]]"],
          source: "Quantitative Trading",
        },
      ],
    });
  });

  it("copies preview Markdown to clipboard and closes on Escape or close button", async () => {
    const onExport = vi.fn();
    const onClose = vi.fn();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    render(
      <ObsidianExportModal
        bookTitle="Quantitative Trading"
        author="Ernest Chan"
        area="Finance & Trading"
        tags={[]}
        progressPercent={50}
        summaryMarkdown="Summary"
        palette={DEFAULT_HIGHLIGHT_PALETTE}
        annotations={[]}
        atomicCards={[]}
        onExport={onExport}
        onClose={onClose}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "複製 Markdown" }));
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText.mock.calls[0]?.[0]).toContain("Quantitative Trading");

    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "關閉匯出視窗" }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
