export interface TextQuoteSelector {
  quote: string;
  prefix?: string;
  suffix?: string;
}

export interface TextMatchRange {
  start: number;
  end: number;
}

export function findTextQuoteMatch(
  fullText: string,
  selector: TextQuoteSelector,
): TextMatchRange | null {
  const { quote, prefix = "", suffix = "" } = selector;
  if (!quote) return null;

  const candidates: number[] = [];
  let cursor = 0;
  while (cursor <= fullText.length) {
    const idx = fullText.indexOf(quote, cursor);
    if (idx === -1) break;
    candidates.push(idx);
    cursor = idx + 1;
  }

  if (candidates.length === 0) return null;
  if (candidates.length === 1) {
    const start = candidates[0]!;
    return { start, end: start + quote.length };
  }

  let bestStart = candidates[0]!;
  let bestScore = -1;

  for (const start of candidates) {
    let score = 0;
    if (prefix) {
      const actualPrefix = fullText.slice(Math.max(0, start - prefix.length), start);
      if (actualPrefix === prefix) score += 2;
    }
    if (suffix) {
      const end = start + quote.length;
      const actualSuffix = fullText.slice(end, end + suffix.length);
      if (actualSuffix === suffix) score += 2;
    }
    if (score > bestScore) {
      bestScore = score;
      bestStart = start;
    }
  }

  return { start: bestStart, end: bestStart + quote.length };
}

export interface InlineTextRun {
  text: string;
  bold?: boolean;
  italic?: boolean;
  code?: boolean;
}

export type ChapterBlock =
  | { type: "heading"; level: 1 | 2 | 3; text: string }
  | { type: "paragraph"; text: string; runs?: readonly InlineTextRun[] }
  | { type: "blockquote"; text: string; runs?: readonly InlineTextRun[] }
  | { type: "list"; ordered: boolean; items: string[] }
  | { type: "image"; src: string; alt?: string };

export interface BookChapterContent {
  id: string;
  title: string;
  text: string;
  blocks?: readonly ChapterBlock[];
  inToc?: boolean;
  tocLevel?: number;
}

export interface ChapterSearchHit {
  chapterId: string;
  chapterTitle: string;
  index: number;
  snippet: string;
}

export function searchBookChapters(
  chapters: readonly BookChapterContent[],
  query: string,
  contextChars = 40,
): ChapterSearchHit[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [];

  const hits: ChapterSearchHit[] = [];
  for (const chapter of chapters) {
    const lower = chapter.text.toLowerCase();
    let cursor = 0;
    while (cursor <= lower.length) {
      const idx = lower.indexOf(needle, cursor);
      if (idx === -1) break;
      const start = Math.max(0, idx - contextChars);
      const end = Math.min(chapter.text.length, idx + needle.length + contextChars);
      hits.push({
        chapterId: chapter.id,
        chapterTitle: chapter.title,
        index: idx,
        snippet: chapter.text.slice(start, end),
      });
      cursor = idx + needle.length;
    }
  }

  return hits;
}

export interface Rect2D {
  x: number;
  y: number;
  width: number;
  height: number;
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

export function normalizeCropRect(
  pixelRect: Rect2D,
  pageWidth: number,
  pageHeight: number,
): Rect2D {
  const x = clamp01(pixelRect.x / pageWidth);
  const y = clamp01(pixelRect.y / pageHeight);
  const width = clamp01(pixelRect.width / pageWidth);
  const height = clamp01(pixelRect.height / pageHeight);
  return { x, y, width, height };
}

export function denormalizeCropRect(
  normRect: Rect2D,
  viewportWidth: number,
  viewportHeight: number,
): Rect2D {
  return {
    x: normRect.x * viewportWidth,
    y: normRect.y * viewportHeight,
    width: normRect.width * viewportWidth,
    height: normRect.height * viewportHeight,
  };
}

export function getVirtualizedPageWindow(
  currentPage: number,
  totalPages: number,
  buffer = 1,
): number[] {
  if (totalPages <= 0) return [];
  const start = Math.max(1, currentPage - buffer);
  const end = Math.min(totalPages, currentPage + buffer);
  const pages: number[] = [];
  for (let p = start; p <= end; p++) {
    pages.push(p);
  }
  return pages;
}
