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
  sup?: boolean;
  footnoteId?: string;
  footnoteChapterId?: string;
}

export interface TextHighlightAnchor<T = string> {
  id: T;
  quote: string;
  prefix?: string | null;
  suffix?: string | null;
}

export interface HighlightedInlineRun<T = string> extends InlineTextRun {
  highlightId?: T;
}

function matchesAnchorContext(
  fullText: string,
  match: TextMatchRange,
  prefix: string,
  suffix: string,
): boolean {
  if (!prefix && !suffix) return true;
  if (prefix) {
    const tailLen = Math.min(prefix.length, 8);
    const expectedTail = prefix.slice(-tailLen);
    const actualBefore = fullText.slice(Math.max(0, match.start - tailLen), match.start);
    if (actualBefore === expectedTail) return true;
  }
  if (suffix) {
    const headLen = Math.min(suffix.length, 8);
    const expectedHead = suffix.slice(0, headLen);
    const actualAfter = fullText.slice(match.end, match.end + headLen);
    if (actualAfter === expectedHead) return true;
  }
  return false;
}

/**
 * Projects text-quote highlight anchors onto styled inline runs without breaking formatting.
 */
export function projectHighlightsOntoRuns<T = string>(
  runs: readonly InlineTextRun[],
  highlights: readonly TextHighlightAnchor<T>[],
): HighlightedInlineRun<T>[] {
  const fullText = runs.map((r) => r.text).join("");
  if (!fullText || highlights.length === 0) {
    return runs.map((r) => ({ ...r }));
  }

  const spans: Array<{ start: number; end: number; highlightId: T }> = [];
  for (const hl of highlights) {
    if (!hl.quote) continue;
    const prefix = hl.prefix ?? "";
    const suffix = hl.suffix ?? "";
    const match = findTextQuoteMatch(fullText, {
      quote: hl.quote,
      prefix: prefix || undefined,
      suffix: suffix || undefined,
    });
    if (!match) continue;
    if (!matchesAnchorContext(fullText, match, prefix, suffix)) continue;
    const overlaps = spans.some((s) => match.start < s.end && match.end > s.start);
    if (overlaps) continue;
    spans.push({ start: match.start, end: match.end, highlightId: hl.id });
  }

  if (spans.length === 0) {
    return runs.map((r) => ({ ...r }));
  }

  spans.sort((a, b) => a.start - b.start);

  const output: HighlightedInlineRun<T>[] = [];
  let cursor = 0;

  for (const run of runs) {
    const runStart = cursor;
    const runEnd = runStart + run.text.length;
    cursor = runEnd;
    if (!run.text) continue;

    let pos = runStart;
    for (const span of spans) {
      if (span.end <= pos) continue;
      if (span.start >= runEnd) break;

      const sliceStart = Math.max(pos, span.start);
      const sliceEnd = Math.min(runEnd, span.end);
      if (sliceStart > pos) {
        output.push({
          ...run,
          text: run.text.slice(pos - runStart, sliceStart - runStart),
        });
      }
      if (sliceEnd > sliceStart) {
        output.push({
          ...run,
          text: run.text.slice(sliceStart - runStart, sliceEnd - runStart),
          highlightId: span.highlightId,
        });
      }
      pos = sliceEnd;
    }

    if (pos < runEnd) {
      output.push({
        ...run,
        text: run.text.slice(pos - runStart),
      });
    }
  }

  return output;
}

export type ChapterBlock =
  | { type: "heading"; level: 1 | 2 | 3; text: string }
  | { type: "paragraph"; text: string; runs?: readonly InlineTextRun[]; isFootnote?: boolean }
  | { type: "blockquote"; text: string; runs?: readonly InlineTextRun[] }
  | { type: "list"; ordered: boolean; items: string[] }
  | { type: "image"; src: string; alt?: string }
  | { type: "table"; headers: string[]; rows: string[][] };

export interface BookChapterContent {
  id: string;
  title: string;
  text: string;
  blocks?: readonly ChapterBlock[];
  footnotes?: Record<string, string>;
  footnoteTargets?: Record<string, string>;
  inToc?: boolean;
  tocLevel?: number;
}

/**
 * Estimates reading time in minutes (~350 CJK chars/min, ~220 Latin words/min).
 */
export function estimateReadingMinutes(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  const cjkCount = (trimmed.match(/[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/g) ?? []).length;
  const nonCjk = trimmed.replace(/[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/g, " ");
  const wordCount = nonCjk
    .split(/\s+/)
    .map((w) => w.trim())
    .filter(Boolean).length;
  const rawMinutes = cjkCount / 350 + wordCount / 220;
  return Math.max(1, Math.round(rawMinutes));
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

/**
 * Computes 0..100 book reading progress weighted by each chapter's character length
 * so short front-matter items (cover, copyright, TOC maps) do not inflate percentage.
 */
export function computeWeightedBookProgress(
  chapterTexts: readonly string[],
  chapterIndex: number,
  intraChapterRatio = 0,
): number {
  if (chapterTexts.length === 0) return 0;
  const clampedIdx = Math.max(0, Math.min(chapterTexts.length - 1, chapterIndex));
  const clampedRatio = clamp01(intraChapterRatio);

  const weights = chapterTexts.map((t) => Math.max(1, t.trim().length));
  const totalWeight = weights.reduce((sum, w) => sum + w, 0);
  if (totalWeight <= 0) return 0;

  let readWeight = 0;
  for (let i = 0; i < clampedIdx; i++) {
    readWeight += weights[i]!;
  }
  readWeight += weights[clampedIdx]! * clampedRatio;

  return Math.min(100, Math.max(0, Math.round((readWeight / totalWeight) * 100)));
}
