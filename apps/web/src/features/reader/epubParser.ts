import JSZip from "jszip";
import type { BookChapterContent, ChapterBlock, InlineTextRun } from "@siftleaf/shared";

function normalizeInlineText(raw: string): string {
  return raw.replace(/\s+/g, " ").trim();
}

function resolveZipPath(baseFilePath: string, relativeRef: string): string {
  const cleanedRef = relativeRef.split("#")[0]?.split("?")[0] ?? "";
  if (!cleanedRef) return "";
  if (cleanedRef.startsWith("/")) return cleanedRef.slice(1);

  const baseSegments = baseFilePath.split("/").slice(0, -1);
  for (const seg of cleanedRef.split("/")) {
    if (!seg || seg === ".") continue;
    if (seg === "..") {
      baseSegments.pop();
    } else {
      baseSegments.push(seg);
    }
  }
  return baseSegments.join("/");
}

function safeDecodeUri(path: string): string {
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
}

function getZipFile(zip: JSZip, path: string): JSZip.JSZipObject | null {
  if (!path) return null;
  const direct = zip.file(path);
  if (direct) return direct;
  const decoded = safeDecodeUri(path);
  return decoded !== path ? zip.file(decoded) : null;
}

interface TocEntry {
  label: string;
  level: number;
}

function setTocEntry(map: Map<string, TocEntry>, path: string, entry: TocEntry): void {
  if (!path || !entry.label) return;
  if (!map.has(path)) map.set(path, entry);
  const decoded = safeDecodeUri(path);
  if (decoded && !map.has(decoded)) map.set(decoded, entry);
}

function walkNavList(
  listEl: Element,
  depth: number,
  navPath: string,
  tocMap: Map<string, TocEntry>,
): void {
  for (const li of Array.from(listEl.children)) {
    if (li.tagName.toLowerCase() !== "li") continue;
    const directChildren = Array.from(li.children);
    const anchor = directChildren.find(
      (c) => c.tagName.toLowerCase() === "a" && c.hasAttribute("href"),
    );
    if (anchor) {
      const href = anchor.getAttribute("href") ?? "";
      const resolved = resolveZipPath(navPath, href);
      const label = normalizeInlineText(anchor.textContent ?? "");
      setTocEntry(tocMap, resolved, { label, level: depth });
    }
    for (const child of directChildren) {
      const tag = child.tagName.toLowerCase();
      if (tag === "ol" || tag === "ul") {
        walkNavList(child, depth + 1, navPath, tocMap);
      }
    }
  }
}

function walkNcxNavPoints(
  parentEl: Element,
  depth: number,
  ncxPath: string,
  tocMap: Map<string, TocEntry>,
): void {
  for (const child of Array.from(parentEl.children)) {
    if (child.tagName.toLowerCase() !== "navpoint") continue;
    const navLabelEl = Array.from(child.children).find(
      (c) => c.tagName.toLowerCase() === "navlabel",
    );
    const textEl = navLabelEl
      ? Array.from(navLabelEl.children).find((c) => c.tagName.toLowerCase() === "text")
      : child.getElementsByTagName("text")[0];
    const contentEl =
      Array.from(child.children).find((c) => c.tagName.toLowerCase() === "content") ??
      child.getElementsByTagName("content")[0];
    const src = contentEl?.getAttribute("src") ?? "";
    const label = normalizeInlineText(textEl?.textContent ?? "");
    const resolved = resolveZipPath(ncxPath, src);
    setTocEntry(tocMap, resolved, { label, level: depth });
    walkNcxNavPoints(child, depth + 1, ncxPath, tocMap);
  }
}

async function extractTocTitleMap(
  opfDoc: Document,
  opfPath: string,
  zip: JSZip,
): Promise<Map<string, TocEntry>> {
  const tocMap = new Map<string, TocEntry>();
  const parser = new DOMParser();
  const manifestItems = Array.from(opfDoc.querySelectorAll("manifest > item"));

  // 1. EPUB 3 Navigation Document (properties="nav")
  const navItem = manifestItems.find((item) => {
    const props = item.getAttribute("properties") ?? "";
    return props.split(/\s+/).includes("nav");
  });
  const navHref = navItem?.getAttribute("href");
  if (navHref) {
    const navPath = resolveZipPath(opfPath, navHref);
    const navHtml = await getZipFile(zip, navPath)?.async("string");
    if (navHtml) {
      const navDoc = parser.parseFromString(navHtml, "text/html");
      const navs = Array.from(navDoc.querySelectorAll("nav"));
      const tocNav =
        navs.find((n) => {
          const epubType = n.getAttribute("epub:type") ?? n.getAttribute("type") ?? "";
          const role = n.getAttribute("role") ?? "";
          return epubType.split(/\s+/).includes("toc") || role === "doc-toc";
        }) ?? navs[0];
      if (tocNav) {
        const rootLists = Array.from(tocNav.children).filter((c) => {
          const tag = c.tagName.toLowerCase();
          return tag === "ol" || tag === "ul";
        });
        if (rootLists.length > 0) {
          for (const listEl of rootLists) {
            walkNavList(listEl, 0, navPath, tocMap);
          }
        } else {
          for (const anchor of Array.from(tocNav.querySelectorAll("a[href]"))) {
            const href = anchor.getAttribute("href") ?? "";
            const resolved = resolveZipPath(navPath, href);
            const label = normalizeInlineText(anchor.textContent ?? "");
            setTocEntry(tocMap, resolved, { label, level: 0 });
          }
        }
      }
    }
  }

  // 2. EPUB 2 NCX Table of Contents (<spine toc="..."> or media-type="application/x-dtbncx+xml")
  const spineTocId = opfDoc.querySelector("spine")?.getAttribute("toc");
  const ncxItem =
    (spineTocId
      ? manifestItems.find((item) => item.getAttribute("id") === spineTocId)
      : undefined) ??
    manifestItems.find((item) => item.getAttribute("media-type") === "application/x-dtbncx+xml");
  const ncxHref = ncxItem?.getAttribute("href");
  if (ncxHref) {
    const ncxPath = resolveZipPath(opfPath, ncxHref);
    const ncxXml = await getZipFile(zip, ncxPath)?.async("string");
    if (ncxXml) {
      const ncxDoc = parser.parseFromString(ncxXml, "application/xml");
      const navMapEl = ncxDoc.getElementsByTagName("navMap")[0];
      if (navMapEl) {
        walkNcxNavPoints(navMapEl, 0, ncxPath, tocMap);
      }
    }
  }

  return tocMap;
}

function guessImageMime(path: string): string {
  const lower = path.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".gif")) return "image/gif";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".svg")) return "image/svg+xml";
  return "application/octet-stream";
}

function extractFootnotes(body: Element): {
  footnotes: Record<string, string>;
  footnoteNodes: Set<Element>;
} {
  const footnotes: Record<string, string> = {};
  const footnoteNodes = new Set<Element>();

  const candidates = Array.from(body.querySelectorAll("[id]"));
  for (const el of candidates) {
    const id = el.getAttribute("id")?.trim();
    if (!id) continue;
    const epubType = el.getAttribute("epub:type") ?? el.getAttribute("type") ?? "";
    const role = el.getAttribute("role") ?? "";
    const tag = el.tagName.toLowerCase();
    const isExplicitFootnote =
      epubType.split(/\s+/).some((t) => t === "footnote" || t === "endnote" || t === "rearnote") ||
      role === "doc-footnote" ||
      role === "doc-endnote" ||
      (tag === "aside" && Boolean(body.querySelector(`a[href="#${id}"]`)));
    if (!isExplicitFootnote) continue;

    const clone = el.cloneNode(true) as Element;
    for (const back of Array.from(
      clone.querySelectorAll("a[role='doc-backlink'], a[epub\\:type='backlink']"),
    )) {
      back.remove();
    }
    const text = normalizeInlineText(clone.textContent ?? "");
    if (text) {
      footnotes[id] = text;
      footnoteNodes.add(el);
    }
  }

  return { footnotes, footnoteNodes };
}

function extractInlineRuns(
  root: Element,
  footnotes: Record<string, string>,
): InlineTextRun[] | undefined {
  const rawRuns: InlineTextRun[] = [];
  let hasFormatting = false;

  const walk = (node: Node, style: { bold?: boolean; italic?: boolean; code?: boolean }) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const value = (node.textContent ?? "").replace(/\s+/g, " ");
      if (!value) return;
      const run: InlineTextRun = {
        text: value,
        ...(style.bold ? { bold: true } : {}),
        ...(style.italic ? { italic: true } : {}),
        ...(style.code ? { code: true } : {}),
      };
      rawRuns.push(run);
      return;
    }

    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as Element;
    const tag = el.tagName.toLowerCase();
    if (tag === "script" || tag === "style" || tag === "noscript" || tag === "img") return;

    if (tag === "a") {
      const href = el.getAttribute("href") ?? "";
      const hashIdx = href.indexOf("#");
      const targetId = hashIdx !== -1 ? href.slice(hashIdx + 1).trim() : "";
      if (targetId && footnotes[targetId]) {
        const label = normalizeInlineText(el.textContent ?? "");
        if (label) {
          hasFormatting = true;
          rawRuns.push({ text: label, footnoteId: targetId });
          return;
        }
      }
    }

    const nextStyle = { ...style };
    if (tag === "strong" || tag === "b") {
      nextStyle.bold = true;
      hasFormatting = true;
    } else if (tag === "em" || tag === "i") {
      nextStyle.italic = true;
      hasFormatting = true;
    } else if (tag === "code") {
      nextStyle.code = true;
      hasFormatting = true;
    }

    for (const child of Array.from(el.childNodes)) {
      walk(child, nextStyle);
    }
  };

  for (const child of Array.from(root.childNodes)) {
    walk(child, {});
  }

  if (!hasFormatting || rawRuns.length === 0) return undefined;

  // Trim leading whitespace on first run and trailing whitespace on last run
  const merged: InlineTextRun[] = [];
  for (const r of rawRuns) {
    const prev = merged[merged.length - 1];
    if (
      prev &&
      !prev.footnoteId &&
      !r.footnoteId &&
      Boolean(prev.bold) === Boolean(r.bold) &&
      Boolean(prev.italic) === Boolean(r.italic) &&
      Boolean(prev.code) === Boolean(r.code)
    ) {
      prev.text += r.text;
    } else {
      merged.push({ ...r });
    }
  }

  if (merged[0] && !merged[0].footnoteId) merged[0].text = merged[0].text.replace(/^\s+/, "");
  const last = merged[merged.length - 1];
  if (last && !last.footnoteId) last.text = last.text.replace(/\s+$/, "");

  const filtered = merged.filter((r) => r.text.length > 0);
  return filtered.length > 0 ? filtered : undefined;
}

function parseTableBlock(tableEl: Element): ChapterBlock | null {
  const theadRows = Array.from(tableEl.querySelectorAll("thead tr"));
  let headers: string[] = [];
  const rows: string[][] = [];

  if (theadRows.length > 0) {
    headers = Array.from(theadRows[0]!.querySelectorAll("th, td")).map((cell) =>
      normalizeInlineText(cell.textContent ?? ""),
    );
  }

  const allRows = Array.from(tableEl.querySelectorAll("tr"));
  for (const tr of allRows) {
    if (tr.closest("thead")) continue;
    const cells = Array.from(tr.querySelectorAll("th, td")).map((cell) =>
      normalizeInlineText(cell.textContent ?? ""),
    );
    if (cells.length === 0 || cells.every((c) => !c)) continue;
    if (
      headers.length === 0 &&
      rows.length === 0 &&
      Array.from(tr.children).every((c) => c.tagName.toLowerCase() === "th")
    ) {
      headers = cells;
    } else {
      rows.push(cells);
    }
  }

  if (headers.length === 0 && rows.length === 0) return null;
  return { type: "table", headers, rows };
}

async function extractSemanticContent(
  doc: Document,
  chapterTitle: string,
  chapterZipPath: string,
  zip: JSZip,
  imageUrlCache: Map<string, string>,
): Promise<{ text: string; blocks: ChapterBlock[]; footnotes?: Record<string, string> }> {
  const body = doc.body;
  if (!body) return { text: "", blocks: [] };

  // Strip executable / non-content tags completely
  for (const el of Array.from(body.querySelectorAll("script, style, noscript"))) {
    el.remove();
  }

  const { footnotes, footnoteNodes } = extractFootnotes(body);

  const resolveImageBlock = async (imgEl: Element): Promise<ChapterBlock | null> => {
    const rawSrc =
      imgEl.getAttribute("src") ??
      imgEl.getAttribute("href") ??
      imgEl.getAttribute("xlink:href") ??
      "";
    if (
      !rawSrc ||
      rawSrc.startsWith("http:") ||
      rawSrc.startsWith("https:") ||
      rawSrc.startsWith("javascript:")
    ) {
      return null;
    }
    const resolvedPath = resolveZipPath(chapterZipPath, rawSrc);
    if (!resolvedPath) return null;

    let blobUrl = imageUrlCache.get(resolvedPath);
    if (!blobUrl) {
      const zipEntry = getZipFile(zip, resolvedPath);
      if (!zipEntry) return null;
      const arrayBuf = await zipEntry.async("arraybuffer");
      const mime = guessImageMime(resolvedPath);
      if (typeof URL.createObjectURL === "function") {
        const blob = new Blob([arrayBuf], { type: mime });
        blobUrl = URL.createObjectURL(blob);
      } else {
        return null;
      }
      imageUrlCache.set(resolvedPath, blobUrl);
    }

    const alt = imgEl.getAttribute("alt")?.trim();
    return {
      type: "image",
      src: blobUrl,
      ...(alt ? { alt } : {}),
    };
  };

  const blocks: ChapterBlock[] = [];
  const blockNodes = Array.from(
    body.querySelectorAll("h1, h2, h3, p, blockquote, ul, ol, img, table"),
  );

  for (const node of blockNodes) {
    if (Array.from(footnoteNodes).some((fn) => fn.contains(node))) continue;
    // Skip paragraphs nested inside blockquote, list items, or table cells (already captured by parent)
    if (node.tagName === "P" && node.closest("blockquote, li, table")) continue;
    if (
      (node.tagName === "UL" || node.tagName === "OL" || node.tagName === "IMG") &&
      node.closest("table")
    ) {
      continue;
    }

    const tag = node.tagName.toLowerCase();
    if (tag === "h1" || tag === "h2" || tag === "h3") {
      const text = normalizeInlineText(node.textContent ?? "");
      if (!text) continue;
      if (tag === "h1" && blocks.length === 0 && text === chapterTitle) continue;
      const level = tag === "h1" ? 1 : tag === "h2" ? 2 : 3;
      blocks.push({ type: "heading", level, text });
    } else if (tag === "p") {
      const text = normalizeInlineText(node.textContent ?? "");
      if (text) {
        const runs = extractInlineRuns(node, footnotes);
        blocks.push(runs ? { type: "paragraph", text, runs } : { type: "paragraph", text });
      }
    } else if (tag === "blockquote") {
      const text = normalizeInlineText(node.textContent ?? "");
      if (text) {
        const runs = extractInlineRuns(node, footnotes);
        blocks.push(runs ? { type: "blockquote", text, runs } : { type: "blockquote", text });
      }
    } else if (tag === "ul" || tag === "ol") {
      const items = Array.from(node.querySelectorAll(":scope > li"))
        .map((li) => normalizeInlineText(li.textContent ?? ""))
        .filter(Boolean);
      if (items.length > 0) {
        blocks.push({ type: "list", ordered: tag === "ol", items });
      }
    } else if (tag === "table") {
      const tableBlock = parseTableBlock(node);
      if (tableBlock) blocks.push(tableBlock);
    } else if (tag === "img") {
      const imgBlock = await resolveImageBlock(node);
      if (imgBlock) blocks.push(imgBlock);
    }
  }

  const hasFootnotes = Object.keys(footnotes).length > 0;
  if (blocks.length > 0) {
    const text = blocks
      .map((b) => {
        if (b.type === "list") return b.items.join("\n");
        if (b.type === "image") return b.alt ?? "";
        if (b.type === "table") {
          return [b.headers.join(" | "), ...b.rows.map((r) => r.join(" | "))]
            .filter(Boolean)
            .join("\n");
        }
        return b.text;
      })
      .filter(Boolean)
      .join("\n\n")
      .trim();
    return hasFootnotes ? { text, blocks, footnotes } : { text, blocks };
  }

  const fallbackText = (body.textContent ?? "").replace(/\s+\n/g, "\n").trim();
  return {
    text: fallbackText,
    blocks: fallbackText ? [{ type: "paragraph", text: fallbackText }] : [],
    ...(hasFootnotes ? { footnotes } : {}),
  };
}

export function revokeEpubObjectUrls(
  chapters: readonly BookChapterContent[] | null | undefined,
): void {
  if (!chapters || typeof URL.revokeObjectURL !== "function") return;
  const seen = new Set<string>();
  for (const ch of chapters) {
    for (const block of ch.blocks ?? []) {
      if (block.type === "image" && block.src.startsWith("blob:") && !seen.has(block.src)) {
        seen.add(block.src);
        URL.revokeObjectURL(block.src);
      }
    }
  }
}

export interface EpubExtractedMetadata {
  title?: string;
  author?: string;
  coverBlob?: Blob;
}

export async function extractEpubMetadata(buffer: ArrayBuffer): Promise<EpubExtractedMetadata> {
  const zip = await JSZip.loadAsync(buffer);
  const containerXml = await zip.file("META-INF/container.xml")?.async("string");
  if (!containerXml) return {};

  const opfMatch = containerXml.match(/full-path="([^"]+)"/);
  const opfPath = opfMatch?.[1];
  if (!opfPath) return {};

  const opfXml = await getZipFile(zip, opfPath)?.async("string");
  if (!opfXml) return {};

  const parser = new DOMParser();
  const opfDoc = parser.parseFromString(opfXml, "application/xml");
  const title = normalizeInlineText(
    opfDoc.getElementsByTagNameNS("*", "title")[0]?.textContent ??
      opfDoc.querySelector("metadata > title")?.textContent ??
      "",
  );
  const author = normalizeInlineText(
    opfDoc.getElementsByTagNameNS("*", "creator")[0]?.textContent ??
      opfDoc.querySelector("metadata > creator")?.textContent ??
      "",
  );

  const manifestItems = Array.from(opfDoc.querySelectorAll("manifest > item"));
  const metaCoverId = Array.from(opfDoc.querySelectorAll("metadata > meta"))
    .find((m) => m.getAttribute("name") === "cover")
    ?.getAttribute("content");

  const coverItem =
    manifestItems.find((item) =>
      (item.getAttribute("properties") ?? "").split(/\s+/).includes("cover-image"),
    ) ??
    (metaCoverId
      ? manifestItems.find((item) => item.getAttribute("id") === metaCoverId)
      : undefined) ??
    manifestItems.find((item) => {
      const id = (item.getAttribute("id") ?? "").toLowerCase();
      const mt = (item.getAttribute("media-type") ?? "").toLowerCase();
      return id.includes("cover") && mt.startsWith("image/");
    });

  let coverBlob: Blob | undefined;
  const coverHref = coverItem?.getAttribute("href");
  if (coverHref) {
    const coverPath = resolveZipPath(opfPath, coverHref);
    const coverEntry = getZipFile(zip, coverPath);
    if (coverEntry) {
      const bytes = await coverEntry.async("arraybuffer");
      const mime = coverItem?.getAttribute("media-type") || guessImageMime(coverPath);
      coverBlob = new Blob([bytes], { type: mime });
    }
  }

  return {
    ...(title ? { title } : {}),
    ...(author ? { author } : {}),
    ...(coverBlob ? { coverBlob } : {}),
  };
}

export async function parseEpubToChapters(buffer: ArrayBuffer): Promise<BookChapterContent[]> {
  const zip = await JSZip.loadAsync(buffer);
  const containerXml = await zip.file("META-INF/container.xml")?.async("string");
  if (!containerXml) return [];

  const opfMatch = containerXml.match(/full-path="([^"]+)"/);
  const opfPath = opfMatch?.[1];
  if (!opfPath) return [];

  const opfXml = await getZipFile(zip, opfPath)?.async("string");
  if (!opfXml) return [];

  const parser = new DOMParser();
  const opfDoc = parser.parseFromString(opfXml, "application/xml");
  const bookTitle = normalizeInlineText(
    opfDoc.getElementsByTagNameNS("*", "title")[0]?.textContent ??
      opfDoc.querySelector("metadata > title")?.textContent ??
      "",
  );
  const tocMap = await extractTocTitleMap(opfDoc, opfPath, zip);

  const manifest = new Map<string, { href: string; isNav: boolean }>();
  for (const item of Array.from(opfDoc.querySelectorAll("manifest > item"))) {
    const id = item.getAttribute("id");
    const href = item.getAttribute("href");
    const props = item.getAttribute("properties") ?? "";
    const isNav = props.split(/\s+/).includes("nav");
    if (id && href) manifest.set(id, { href, isNav });
  }

  const chapters: BookChapterContent[] = [];
  const spineItems = Array.from(opfDoc.querySelectorAll("spine > itemref"));
  const imageUrlCache = new Map<string, string>();
  const hasOfficialToc = tocMap.size > 0;

  for (let i = 0; i < spineItems.length; i++) {
    const idref = spineItems[i]?.getAttribute("idref");
    const entry = idref ? manifest.get(idref) : undefined;
    if (!entry || entry.isNav) continue;

    const fullPath = resolveZipPath(opfPath, entry.href);
    const rawHtml = await getZipFile(zip, fullPath)?.async("string");
    if (!rawHtml) continue;

    const doc = parser.parseFromString(rawHtml, "text/html");
    const tocEntry = tocMap.get(fullPath) ?? tocMap.get(safeDecodeUri(fullPath));
    const headingEl = doc.body?.querySelector("h1, h2, h3");
    const bodyHeading = headingEl ? normalizeInlineText(headingEl.textContent ?? "") : "";
    const docTitle = normalizeInlineText(doc.title ?? "");
    const usableDocTitle = docTitle && (!bookTitle || docTitle !== bookTitle) ? docTitle : "";
    const title = hasOfficialToc
      ? (tocEntry?.label || bodyHeading || usableDocTitle || "").trim()
      : (bodyHeading || usableDocTitle || `Chapter ${chapters.length + 1}`).trim();

    const { text, blocks, footnotes } = await extractSemanticContent(
      doc,
      title,
      fullPath,
      zip,
      imageUrlCache,
    );
    if (!text && blocks.length === 0) continue;

    chapters.push({
      id: `epub-ch-${i + 1}`,
      title,
      text,
      blocks,
      ...(footnotes ? { footnotes } : {}),
      ...(hasOfficialToc
        ? {
            inToc: Boolean(tocEntry),
            ...(tocEntry ? { tocLevel: tocEntry.level } : {}),
          }
        : {}),
    });
  }

  return chapters;
}
