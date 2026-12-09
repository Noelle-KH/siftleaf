import JSZip from "jszip";
import type { BookChapterContent } from "@siftleaf/shared";

function stripHtmlToText(html: string): string {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, "text/html");
  return (doc.body?.textContent ?? "").replace(/\s+\n/g, "\n").trim();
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

    const text = stripHtmlToText(rawHtml);
    if (!text) continue;

    const titleMatch = rawHtml.match(
      /<title[^>]*>([^<]+)<\/title>|<h[1-3][^>]*>([^<]+)<\/h[1-3]>/i,
    );
    const title = (titleMatch?.[1] ?? titleMatch?.[2] ?? `Chapter ${chapters.length + 1}`).trim();
    chapters.push({
      id: `epub-ch-${i + 1}`,
      title,
      text,
    });
  }

  return chapters;
}
