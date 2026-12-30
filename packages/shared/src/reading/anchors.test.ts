import { describe, expect, it } from "vitest";
import {
  computeWeightedBookProgress,
  denormalizeCropRect,
  estimateReadingMinutes,
  findTextQuoteMatch,
  getVirtualizedPageWindow,
  normalizeCropRect,
  projectHighlightsOntoRuns,
  searchBookChapters,
} from "./anchors.js";

describe("M3 EPUB/PDF reading helpers", () => {
  it("resolves EPUB TextQuote fallback accurately using prefix/suffix disambiguation", () => {
    const chapterText =
      "Risk management is key. Always manage risk. Never ignore risk when trading leverage.";

    // "risk" appears multiple times; prefix + suffix picks the second occurrence
    const match = findTextQuoteMatch(chapterText, {
      quote: "risk",
      prefix: "Never ignore ",
      suffix: " when trading",
    });

    expect(match).not.toBeNull();
    expect(chapterText.slice(match!.start, match!.end)).toBe("risk");
    expect(chapterText.slice(match!.start - 13, match!.start)).toBe("Never ignore ");

    // Fallback to direct quote match if prefix/suffix drifted slightly
    const direct = findTextQuoteMatch(chapterText, {
      quote: "Always manage risk",
      prefix: "drifted ",
      suffix: " drifted",
    });
    expect(direct).toEqual({
      start: chapterText.indexOf("Always manage risk"),
      end: chapterText.indexOf("Always manage risk") + "Always manage risk".length,
    });

    // Missing quote returns null
    expect(findTextQuoteMatch(chapterText, { quote: "nonexistent" })).toBeNull();
  });

  it("searches across chapters and returns contextual snippets", () => {
    const chapters = [
      {
        id: "ch1",
        title: "Chapter 1: Focus",
        text: "Deep work requires uninterrupted focus blocks.",
      },
      {
        id: "ch2",
        title: "Chapter 2: Systems",
        text: "Build systems that protect your focus daily.",
      },
    ];

    const results = searchBookChapters(chapters, "FOCUS");
    expect(results).toHaveLength(2);
    expect(results[0]?.chapterId).toBe("ch1");
    expect(results[0]?.snippet.toLowerCase()).toContain("focus");
    expect(results[1]?.chapterId).toBe("ch2");

    expect(searchBookChapters(chapters, "   ")).toEqual([]);
  });

  it("normalizes and denormalizes PDF crop coordinates across desktop (1440px) and mobile (390px) with < 1px error", () => {
    const desktopRect = { x: 144, y: 200, width: 720, height: 400 };
    const norm = normalizeCropRect(desktopRect, 1440, 2000);

    expect(norm).toEqual({ x: 0.1, y: 0.1, width: 0.5, height: 0.2 });

    const mobilePx = denormalizeCropRect(norm, 390, 540);
    expect(Math.abs(mobilePx.x - 39)).toBeLessThan(1);
    expect(Math.abs(mobilePx.y - 54)).toBeLessThan(1);
    expect(Math.abs(mobilePx.width - 195)).toBeLessThan(1);
    expect(Math.abs(mobilePx.height - 108)).toBeLessThan(1);

    // Clamps out-of-bounds values cleanly into [0..1]
    const clamped = normalizeCropRect({ x: -10, y: 0, width: 2000, height: 500 }, 1000, 1000);
    expect(clamped.x).toBe(0);
    expect(clamped.width).toBe(1);
  });

  it("computes virtualized PDF page window (current +/- 1 page)", () => {
    expect(getVirtualizedPageWindow(1, 50)).toEqual([1, 2]);
    expect(getVirtualizedPageWindow(5, 50)).toEqual([4, 5, 6]);
    expect(getVirtualizedPageWindow(50, 50)).toEqual([49, 50]);
    expect(getVirtualizedPageWindow(1, 0)).toEqual([]);
  });

  it("projects highlights across inline runs while preserving formatting and prefix/suffix disambiguation", () => {
    const runs = [
      { text: "Use " },
      { text: "bold", bold: true },
      { text: " and " },
      { text: "italic", italic: true },
      { text: " safely." },
    ];
    const crossRun = projectHighlightsOntoRuns(runs, [
      { id: "h1", quote: "bold and italic", prefix: "Use ", suffix: " safely." },
    ]);
    expect(crossRun).toEqual([
      { text: "Use " },
      { text: "bold", bold: true, highlightId: "h1" },
      { text: " and ", highlightId: "h1" },
      { text: "italic", italic: true, highlightId: "h1" },
      { text: " safely." },
    ]);

    // Disambiguates duplicate quote within the same paragraph
    const dup = projectHighlightsOntoRuns(
      [{ text: "Manage risk first, never ignore risk later." }],
      [{ id: "h2", quote: "risk", prefix: "never ignore ", suffix: " later." }],
    );
    expect(dup).toEqual([
      { text: "Manage risk first, never ignore " },
      { text: "risk", highlightId: "h2" },
      { text: " later." },
    ]);

    // Prevents cross-paragraph false positives when prefix/suffix do not match
    const otherPara = projectHighlightsOntoRuns(
      [{ text: "Always manage risk carefully." }],
      [{ id: "h3", quote: "risk", prefix: "Never ignore ", suffix: " when trading." }],
    );
    expect(otherPara).toEqual([{ text: "Always manage risk carefully." }]);

    // Legacy highlight without prefix/suffix still matches
    const legacy = projectHighlightsOntoRuns(
      [{ text: "Simple quote here." }],
      [{ id: "h4", quote: "quote" }],
    );
    expect(legacy).toEqual([
      { text: "Simple " },
      { text: "quote", highlightId: "h4" },
      { text: " here." },
    ]);

    // Multiple non-overlapping highlights in one paragraph
    const multi = projectHighlightsOntoRuns(
      [{ text: "Alpha beta gamma delta." }],
      [
        { id: "h5", quote: "Alpha" },
        { id: "h6", quote: "gamma" },
      ],
    );
    expect(multi).toEqual([
      { text: "Alpha", highlightId: "h5" },
      { text: " beta " },
      { text: "gamma", highlightId: "h6" },
      { text: " delta." },
    ]);
  });

  it("estimates reading minutes for empty, short, CJK, English, and mixed text", () => {
    expect(estimateReadingMinutes("")).toBe(0);
    expect(estimateReadingMinutes("   \n\t ")).toBe(0);
    expect(estimateReadingMinutes("Short note.")).toBe(1);
    expect(estimateReadingMinutes("中".repeat(700))).toBe(2);
    expect(estimateReadingMinutes("word ".repeat(440))).toBe(2);
    expect(estimateReadingMinutes(`${"中".repeat(350)} ${"word ".repeat(220)}`)).toBe(2);
  });

  it("computes character-weighted book progress so short front-matter does not inflate percentage", () => {
    expect(computeWeightedBookProgress([], 0, 0)).toBe(0);

    // Equal-length chapters
    expect(computeWeightedBookProgress(["aaaa", "bbbb"], 0, 0)).toBe(0);
    expect(computeWeightedBookProgress(["aaaa", "bbbb"], 0, 0.5)).toBe(25);
    expect(computeWeightedBookProgress(["aaaa", "bbbb"], 1, 0)).toBe(50);
    expect(computeWeightedBookProgress(["aaaa", "bbbb"], 1, 1)).toBe(100);

    // Realistic book: 6 short front-matter items (200 chars each) + 20 long chapters (10,000 chars each)
    const realisticChapters = [
      ...Array.from({ length: 6 }, () => "x".repeat(200)),
      ...Array.from({ length: 20 }, () => "y".repeat(10_000)),
    ];
    // Jumping to the 7th item (index 6) is ~0.6% of total characters, so ~1%, NOT 27%
    expect(computeWeightedBookProgress(realisticChapters, 6, 0)).toBe(1);
    expect(computeWeightedBookProgress(realisticChapters, 25, 1)).toBe(100);
  });
});
