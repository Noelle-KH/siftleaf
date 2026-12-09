import { describe, expect, it } from "vitest";
import {
  denormalizeCropRect,
  findTextQuoteMatch,
  getVirtualizedPageWindow,
  normalizeCropRect,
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
});
