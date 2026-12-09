import { describe, expect, it } from "vitest";
import { DEFAULT_HIGHLIGHT_PALETTE } from "../constants/design-tokens.js";
import {
  buildRelativeImagePath,
  escapeYamlString,
  renderAtomicCardMarkdown,
  renderBookNoteMarkdown,
  slugifyFilename,
} from "./renderer.js";

describe("M5 Obsidian template renderer (packages/shared)", () => {
  it("escapes YAML special characters and slugifies filenames safely", () => {
    expect(escapeYamlString('Trading: "Risk" & Reward')).toBe('"Trading: \\"Risk\\" & Reward"');
    expect(escapeYamlString("Simple Title")).toBe("Simple Title");

    expect(slugifyFilename("Quantitative Trading: How to Build!")).toBe(
      "quantitative-trading-how-to-build",
    );
    expect(slugifyFilename("深度工作力：淺薄時代的專注")).toBe("深度工作力-淺薄時代的專注");
    expect(buildRelativeImagePath("quant-book", 1)).toBe("assets/quant-book/fig-01.png");
    expect(buildRelativeImagePath("quant-book", 12, "jpg", "media/{{book_slug}}/")).toBe(
      "media/quant-book/fig-12.jpg",
    );
  });

  it("renders Mode A book note grouped by chapter or highlight color with YAML escaping and image relative paths", () => {
    const baseData = {
      title: 'Trading: "Edge" & Sizing',
      author: "Ernest Chan",
      area: "Finance & Trading",
      tags: ["quant", "trading"],
      progressPercent: 85,
      date: "2026-12-09",
      summaryMarkdown: "Risk control is the primary edge.",
      palette: DEFAULT_HIGHLIGHT_PALETTE,
      annotations: [
        {
          id: "a1",
          type: "highlight" as const,
          colorKey: "yellow" as const,
          chapterTitle: "Chapter 1",
          textQuote: "Never risk ruin.",
          noteMarkdown: "Core principle",
          imageRelativePath: null,
        },
        {
          id: "a2",
          type: "pdf_crop" as const,
          colorKey: "blue" as const,
          chapterTitle: "Chapter 2",
          textQuote: null,
          noteMarkdown: "Equity curve diagram",
          imageRelativePath: "assets/trading-edge-sizing/fig-01.png",
        },
      ],
    };

    const byChapter = renderBookNoteMarkdown({ ...baseData, groupBy: "chapter" });
    expect(byChapter).toContain('title: "Trading: \\"Edge\\" & Sizing"');
    expect(byChapter).toContain("領域：[[Finance & Trading]]");
    expect(byChapter).toContain("## 整書總結");
    expect(byChapter).toContain("### Chapter 1");
    expect(byChapter).toContain("### Chapter 2");
    expect(byChapter).toContain("> [!tip]");
    expect(byChapter).toContain("![](assets/trading-edge-sizing/fig-01.png)");
    expect(byChapter).toContain("## 復盤與可拆成卡片的洞見");

    const byColor = renderBookNoteMarkdown({ ...baseData, groupBy: "color" });
    expect(byColor).toContain("### 核心觀點");
    expect(byColor).toContain("### 行動清單");
  });

  it("renders Mode B atomic card matching Card.md structure", () => {
    const md = renderAtomicCardMarkdown({
      title: "Half-Kelly Position Sizing",
      tags: ["finance", "risk"],
      coreInsight: "Half-Kelly halves drawdown volatility while keeping 75% of growth rate.",
      relatedLinks: ["[[Finance & Trading]]", "[[Risk Management]]"],
      source: "Quantitative Trading — Ch. 6",
    });

    expect(md).toContain("---");
    expect(md).toContain("# Half-Kelly Position Sizing");
    expect(md).toContain("## 核心觀點");
    expect(md).toContain("## 延伸連結");
    expect(md).toContain("- [[Finance & Trading]]");
    expect(md).toContain("## 來源");
    expect(md).toContain("Quantitative Trading — Ch. 6");
  });

  it("handles empty fields, custom templates, and atomic cards without links", () => {
    expect(escapeYamlString("")).toBe('""');
    expect(slugifyFilename("!!!")).toBe("untitled");

    const custom = renderBookNoteMarkdown({
      title: "Empty Book",
      author: "",
      area: null,
      tags: [],
      progressPercent: 0,
      date: "2026-12-09",
      summaryMarkdown: null,
      groupBy: "chapter",
      palette: [],
      annotations: [],
      customTemplate: "# {{title}} by {{author}} {{unknown_var}}\n{{summary}}\n{{highlights}}",
    });
    expect(custom).toContain("# Empty Book by Unknown ");
    expect(custom).toContain("_尚無整書總結_");
    expect(custom).toContain("_尚無劃線筆記_");

    const minimalCard = renderAtomicCardMarkdown({
      title: "Solo Idea",
      tags: [],
      coreInsight: "Standalone insight.",
      relatedLinks: [],
      source: "Notes",
    });
    expect(minimalCard).toContain("# Solo Idea");
    expect(minimalCard).toContain("- ");
  });
});
