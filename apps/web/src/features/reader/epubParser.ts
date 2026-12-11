import JSZip from "jszip";
import type { BookChapterContent, ChapterBlock } from "@siftleaf/shared";

function normalizeInlineText(raw: string): string {
  return raw.replace(/\s+/g, " ").trim();
}

function extractSemanticContent(
  html: string,
  chapterTitle: string,
): { text: string; blocks: ChapterBlock[] } {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, "text/html");
  const body = doc.body;
  if (!body) return { text: "", blocks: [] };

  // Strip executable / non-content tags completely
  for (const el of Array.from(body.querySelectorAll("script, style, noscript"))) {
    el.remove();
  }

  const blocks: ChapterBlock[] = [];
  const blockNodes = Array.from(body.querySelectorAll("h1, h2, h3, p, blockquote, ul, ol"));

  for (const node of blockNodes) {
    // Skip paragraphs nested inside blockquote or list items (already captured by parent)
    if (node.tagName === "P" && node.closest("blockquote, li")) continue;

    const tag = node.tagName.toLowerCase();
    if (tag === "h1" || tag === "h2" || tag === "h3") {
      const text = normalizeInlineText(node.textContent ?? "");
      if (!text) continue;
      // Avoid repeating the exact chapter H1 title already rendered by ReaderShell
      if (tag === "h1" && blocks.length === 0 && text === chapterTitle) continue;
      const level = tag === "h1" ? 1 : tag === "h2" ? 2 : 3;
      blocks.push({ type: "heading", level, text });
    } else if (tag === "p") {
      const text = normalizeInlineText(node.textContent ?? "");
      if (text) blocks.push({ type: "paragraph", text });
    } else if (tag === "blockquote") {
      const text = normalizeInlineText(node.textContent ?? "");
      if (text) blocks.push({ type: "blockquote", text });
    } else if (tag === "ul" || tag === "ol") {
      const items = Array.from(node.querySelectorAll(":scope > li"))
        .map((li) => normalizeInlineText(li.textContent ?? ""))
        .filter(Boolean);
      if (items.length > 0) {
        blocks.push({ type: "list", ordered: tag === "ol", items });
      }
    }
  }

  if (blocks.length > 0) {
    const text = blocks
      .map((b) => (b.type === "list" ? b.items.join("\n") : b.text))
      .join("\n\n")
      .trim();
    return { text, blocks };
  }

  const fallbackText = (body.textContent ?? "").replace(/\s+\n/g, "\n").trim();
  return {
    text: fallbackText,
    blocks: fallbackText ? [{ type: "paragraph", text: fallbackText }] : [],
  };
}

export async function parseEpubToChapters(buffer: ArrayBuffer): Promise<BookChapterContent[]> {
  const zip = await JSZip.loadAsync(buffer);
  const containerXml = await zip.file("META-INF/container.xml")?.async("string");
  if (!containerXml) return [];

  const opfMatch = containerXml.match(/full-path="([^"]+)"/);
  const opfPath = opfMatch?.[1];
  if (!opfPath) return [];

  const opfXml = await zip.file(opfPath)?.async("string");
  if (!opfXml) return [];

  const baseDir = opfPath.includes("/") ? opfPath.slice(0, opfPath.lastIndexOf("/") + 1) : "";
  const parser = new DOMParser();
  const opfDoc = parser.parseFromString(opfXml, "application/xml");

  const manifest = new Map<string, string>();
  for (const item of Array.from(opfDoc.querySelectorAll("manifest > item"))) {
    const id = item.getAttribute("id");
    const href = item.getAttribute("href");
    if (id && href) manifest.set(id, href);
  }

  const chapters: BookChapterContent[] = [];
  const spineItems = Array.from(opfDoc.querySelectorAll("spine > itemref"));

  for (let i = 0; i < spineItems.length; i++) {
    const idref = spineItems[i]?.getAttribute("idref");
    const href = idref ? manifest.get(idref) : undefined;
    if (!href) continue;

    const fullPath = `${baseDir}${href.split("#")[0]}`;
    const rawHtml = await zip.file(fullPath)?.async("string");
    if (!rawHtml) continue;

    const titleMatch = rawHtml.match(
      /<title[^>]*>([^<]+)<\/title>|<h[1-3][^>]*>([^<]+)<\/h[1-3]>/i,
    );
    const title = (titleMatch?.[1] ?? titleMatch?.[2] ?? `Chapter ${chapters.length + 1}`).trim();
    const { text, blocks } = extractSemanticContent(rawHtml, title);
    if (!text) continue;

    chapters.push({
      id: `epub-ch-${i + 1}`,
      title,
      text,
      blocks,
    });
  }

  return chapters;
}
