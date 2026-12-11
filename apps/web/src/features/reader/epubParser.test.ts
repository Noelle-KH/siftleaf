import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { parseEpubToChapters } from "./epubParser";

describe("parseEpubToChapters", () => {
  it("extracts ordered spine chapters and titles from a valid EPUB archive", async () => {
    const zip = new JSZip();
    zip.file("mimetype", "application/epub+zip");
    zip.file(
      "META-INF/container.xml",
      `<?xml version="1.0"?><container version="1.0"><rootfiles><rootfile full-path="OEBPS/content.opf"/></rootfiles></container>`,
    );
    zip.file(
      "OEBPS/content.opf",
      `<?xml version="1.0"?><package><manifest>
        <item id="ch1" href="ch1.xhtml" media-type="application/xhtml+xml"/>
        <item id="ch2" href="ch2.xhtml" media-type="application/xhtml+xml"/>
      </manifest><spine>
        <itemref idref="ch1"/>
        <itemref idref="ch2"/>
      </spine></package>`,
    );
    zip.file(
      "OEBPS/ch1.xhtml",
      `<html><head><title>Chapter One</title></head><body><h1>Chapter One</h1><p>First chapter body.</p></body></html>`,
    );
    zip.file(
      "OEBPS/ch2.xhtml",
      `<html><body><h2>Second Heading</h2><p>Second chapter text.</p></body></html>`,
    );

    const buf = await zip.generateAsync({ type: "arraybuffer" });
    const chapters = await parseEpubToChapters(buf);

    expect(chapters).toHaveLength(2);
    expect(chapters[0]?.title).toBe("Chapter One");
    expect(chapters[0]?.text).toContain("First chapter body.");
    expect(chapters[1]?.title).toBe("Second Heading");
    expect(chapters[1]?.text).toContain("Second chapter text.");
  });

  it("returns empty array when container.xml or OPF is missing", async () => {
    const zip = new JSZip();
    zip.file("random.txt", "hello");
    const buf = await zip.generateAsync({ type: "arraybuffer" });

    expect(await parseEpubToChapters(buf)).toEqual([]);
  });

  it("extracts structured semantic blocks (headings, paragraphs, blockquotes, lists) and strips scripts", async () => {
    const zip = new JSZip();
    zip.file("mimetype", "application/epub+zip");
    zip.file(
      "META-INF/container.xml",
      `<?xml version="1.0"?><container version="1.0"><rootfiles><rootfile full-path="OEBPS/content.opf"/></rootfiles></container>`,
    );
    zip.file(
      "OEBPS/content.opf",
      `<?xml version="1.0"?><package><manifest>
        <item id="ch1" href="ch1.xhtml" media-type="application/xhtml+xml"/>
      </manifest><spine>
        <itemref idref="ch1"/>
      </spine></package>`,
    );
    zip.file(
      "OEBPS/ch1.xhtml",
      `<html><head><title>Structured Chapter</title></head><body>
        <h1>Structured Chapter</h1>
        <script>window.__xss = true;</script>
        <h2>Key Idea</h2>
        <p>First paragraph with <strong>emphasis</strong>.</p>
        <blockquote>Deep focus creates compounding value.</blockquote>
        <ul><li>Point A</li><li>Point B</li></ul>
      </body></html>`,
    );

    const buf = await zip.generateAsync({ type: "arraybuffer" });
    const chapters = await parseEpubToChapters(buf);

    expect(chapters).toHaveLength(1);
    const ch = chapters[0]!;
    expect(ch.text).not.toContain("__xss");
    expect(ch.blocks).toEqual([
      { type: "heading", level: 2, text: "Key Idea" },
      { type: "paragraph", text: "First paragraph with emphasis." },
      { type: "blockquote", text: "Deep focus creates compounding value." },
      { type: "list", ordered: false, items: ["Point A", "Point B"] },
    ]);
  });
});
