import JSZip from "jszip";
import { describe, expect, it, vi } from "vitest";
import { extractEpubMetadata, parseEpubToChapters, revokeEpubObjectUrls } from "./epubParser";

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
      {
        type: "paragraph",
        text: "First paragraph with emphasis.",
        runs: [{ text: "First paragraph with " }, { text: "emphasis", bold: true }, { text: "." }],
      },
      { type: "blockquote", text: "Deep focus creates compounding value." },
      { type: "list", ordered: false, items: ["Point A", "Point B"] },
    ]);
  });

  it("extracts inline strong/em/code runs and restores EPUB ZIP images as revocable Blob URLs", async () => {
    const zip = new JSZip();
    zip.file("mimetype", "application/epub+zip");
    zip.file(
      "META-INF/container.xml",
      `<?xml version="1.0"?><container version="1.0"><rootfiles><rootfile full-path="OEBPS/content.opf"/></rootfiles></container>`,
    );
    zip.file(
      "OEBPS/content.opf",
      `<?xml version="1.0"?><package><manifest>
        <item id="ch1" href="text/ch1.xhtml" media-type="application/xhtml+xml"/>
        <item id="img1" href="images/fig1.png" media-type="image/png"/>
      </manifest><spine>
        <itemref idref="ch1"/>
      </spine></package>`,
    );
    // Minimal PNG header bytes
    zip.file(
      "OEBPS/images/fig1.png",
      new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    );
    zip.file(
      "OEBPS/text/ch1.xhtml",
      `<html><head><title>Rich Chapter</title></head><body>
        <p>Use <strong>bold</strong>, <em>italic</em>, and <code>const x = 1</code> safely.</p>
        <img src="../images/fig1.png" alt="Diagram 1" onerror="alert(1)" />
      </body></html>`,
    );

    const origCreate = URL.createObjectURL;
    const origRevoke = URL.revokeObjectURL;
    const createMock = vi.fn().mockReturnValue("blob:siftleaf-test-fig1");
    const revokeMock = vi.fn();
    URL.createObjectURL = createMock;
    URL.revokeObjectURL = revokeMock;

    try {
      const buf = await zip.generateAsync({ type: "arraybuffer" });
      const chapters = await parseEpubToChapters(buf);

      expect(chapters).toHaveLength(1);
      const blocks = chapters[0]!.blocks!;
      expect(blocks[0]).toEqual({
        type: "paragraph",
        text: "Use bold, italic, and const x = 1 safely.",
        runs: [
          { text: "Use " },
          { text: "bold", bold: true },
          { text: ", " },
          { text: "italic", italic: true },
          { text: ", and " },
          { text: "const x = 1", code: true },
          { text: " safely." },
        ],
      });
      expect(blocks[1]).toEqual({
        type: "image",
        src: "blob:siftleaf-test-fig1",
        alt: "Diagram 1",
      });

      revokeEpubObjectUrls(chapters);
      expect(revokeMock).toHaveBeenCalledWith("blob:siftleaf-test-fig1");
    } finally {
      URL.createObjectURL = origCreate;
      URL.revokeObjectURL = origRevoke;
    }
  });

  it("prefers EPUB 2 toc.ncx labels over repeated <head><title> book titles", async () => {
    const zip = new JSZip();
    zip.file("mimetype", "application/epub+zip");
    zip.file(
      "META-INF/container.xml",
      `<?xml version="1.0"?><container version="1.0"><rootfiles><rootfile full-path="OEBPS/content.opf"/></rootfiles></container>`,
    );
    zip.file(
      "OEBPS/content.opf",
      `<?xml version="1.0"?>
      <package xmlns="http://www.idpf.org/2007/opf" xmlns:dc="http://purl.org/dc/elements/1.1/">
        <metadata><dc:title>反脆弱</dc:title></metadata>
        <manifest>
          <item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
          <item id="c1" href="text/p1.xhtml" media-type="application/xhtml+xml"/>
          <item id="c2" href="text/p2.xhtml" media-type="application/xhtml+xml"/>
          <item id="c3" href="text/p3.xhtml" media-type="application/xhtml+xml"/>
        </manifest>
        <spine toc="ncx">
          <itemref idref="c1"/>
          <itemref idref="c2"/>
          <itemref idref="c3"/>
        </spine>
      </package>`,
    );
    zip.file(
      "OEBPS/toc.ncx",
      `<?xml version="1.0"?>
      <ncx xmlns="http://www.daisy.org/z3986/2005/ncx/">
        <navMap>
          <navPoint id="np1" playOrder="1">
            <navLabel><text>導讀</text></navLabel>
            <content src="text/p1.xhtml"/>
          </navPoint>
          <navPoint id="np2" playOrder="2">
            <navLabel><text>第一章 隨機性</text></navLabel>
            <content src="text/p2.xhtml#sec1"/>
            <navPoint id="np3" playOrder="3">
              <navLabel><text>第二章 過度補償</text></navLabel>
              <content src="text/p3.xhtml"/>
            </navPoint>
          </navPoint>
        </navMap>
      </ncx>`,
    );
    zip.file(
      "OEBPS/text/p1.xhtml",
      `<html><head><title>反脆弱</title></head><body><p>Intro body</p></body></html>`,
    );
    zip.file(
      "OEBPS/text/p2.xhtml",
      `<html><head><title>反脆弱</title></head><body><p>Chapter 1 body</p></body></html>`,
    );
    zip.file(
      "OEBPS/text/p3.xhtml",
      `<html><head><title>反脆弱</title></head><body><p>Chapter 2 body</p></body></html>`,
    );

    const buf = await zip.generateAsync({ type: "arraybuffer" });
    const chapters = await parseEpubToChapters(buf);

    expect(chapters.map((c) => c.title)).toEqual(["導讀", "第一章 隨機性", "第二章 過度補償"]);
  });

  it("prefers EPUB 3 nav.xhtml TOC labels over generic <head><title>", async () => {
    const zip = new JSZip();
    zip.file("mimetype", "application/epub+zip");
    zip.file(
      "META-INF/container.xml",
      `<?xml version="1.0"?><container version="1.0"><rootfiles><rootfile full-path="EPUB/package.opf"/></rootfiles></container>`,
    );
    zip.file(
      "EPUB/package.opf",
      `<?xml version="1.0"?>
      <package xmlns="http://www.idpf.org/2007/opf" version="3.0">
        <manifest>
          <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
          <item id="ch1" href="ch1.xhtml" media-type="application/xhtml+xml"/>
          <item id="ch2" href="ch2.xhtml" media-type="application/xhtml+xml"/>
        </manifest>
        <spine>
          <itemref idref="ch1"/>
          <itemref idref="ch2"/>
        </spine>
      </package>`,
    );
    zip.file(
      "EPUB/nav.xhtml",
      `<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
        <body>
          <nav epub:type="toc">
            <ol>
              <li><a href="ch1.xhtml">Part I: Foundations</a></li>
              <li><a href="ch2.xhtml#top">Part II: Practice</a></li>
            </ol>
          </nav>
        </body>
      </html>`,
    );
    zip.file(
      "EPUB/ch1.xhtml",
      `<html><head><title>Book Title</title></head><body><p>Content 1</p></body></html>`,
    );
    zip.file(
      "EPUB/ch2.xhtml",
      `<html><head><title>Book Title</title></head><body><p>Content 2</p></body></html>`,
    );

    const buf = await zip.generateAsync({ type: "arraybuffer" });
    const chapters = await parseEpubToChapters(buf);

    expect(chapters.map((c) => c.title)).toEqual(["Part I: Foundations", "Part II: Practice"]);
  });

  it("falls back to body heading (including nested tags) over book-title <head><title>, and avoids repeating dc:title", async () => {
    const zip = new JSZip();
    zip.file("mimetype", "application/epub+zip");
    zip.file(
      "META-INF/container.xml",
      `<?xml version="1.0"?><container version="1.0"><rootfiles><rootfile full-path="OEBPS/content.opf"/></rootfiles></container>`,
    );
    zip.file(
      "OEBPS/content.opf",
      `<?xml version="1.0"?>
      <package xmlns="http://www.idpf.org/2007/opf" xmlns:dc="http://purl.org/dc/elements/1.1/">
        <metadata><dc:title>反脆弱</dc:title></metadata>
        <manifest>
          <item id="c1" href="c1.xhtml" media-type="application/xhtml+xml"/>
          <item id="c2" href="c2.xhtml" media-type="application/xhtml+xml"/>
        </manifest>
        <spine>
          <itemref idref="c1"/>
          <itemref idref="c2"/>
        </spine>
      </package>`,
    );
    zip.file(
      "OEBPS/c1.xhtml",
      `<html><head><title>反脆弱</title></head><body><h1><span>第八章</span> 預測</h1><p>Body 1</p></body></html>`,
    );
    zip.file(
      "OEBPS/c2.xhtml",
      `<html><head><title>反脆弱</title></head><body><p>Body 2 without heading</p></body></html>`,
    );

    const buf = await zip.generateAsync({ type: "arraybuffer" });
    const chapters = await parseEpubToChapters(buf);

    expect(chapters.map((c) => c.title)).toEqual(["第八章 預測", "Chapter 2"]);
  });

  it("loads spine items with URL-encoded href paths", async () => {
    const zip = new JSZip();
    zip.file("mimetype", "application/epub+zip");
    zip.file(
      "META-INF/container.xml",
      `<?xml version="1.0"?><container version="1.0"><rootfiles><rootfile full-path="OEBPS/content.opf"/></rootfiles></container>`,
    );
    zip.file(
      "OEBPS/content.opf",
      `<?xml version="1.0"?><package><manifest>
        <item id="c1" href="Text/ch%201.xhtml" media-type="application/xhtml+xml"/>
      </manifest><spine>
        <itemref idref="c1"/>
      </spine></package>`,
    );
    zip.file(
      "OEBPS/Text/ch 1.xhtml",
      `<html><body><h1>Encoded Chapter</h1><p>Loaded cleanly.</p></body></html>`,
    );

    const buf = await zip.generateAsync({ type: "arraybuffer" });
    const chapters = await parseEpubToChapters(buf);

    expect(chapters).toHaveLength(1);
    expect(chapters[0]?.title).toBe("Encoded Chapter");
    expect(chapters[0]?.text).toContain("Loaded cleanly.");
  });

  it("excludes spine nav.xhtml, preserves nested TOC tocLevel, and marks non-TOC frontmatter without fake Chapter N titles", async () => {
    const zip = new JSZip();
    zip.file("mimetype", "application/epub+zip");
    zip.file(
      "META-INF/container.xml",
      `<?xml version="1.0"?><container version="1.0"><rootfiles><rootfile full-path="OEBPS/content.opf"/></rootfiles></container>`,
    );
    zip.file(
      "OEBPS/content.opf",
      `<?xml version="1.0"?>
      <package xmlns="http://www.idpf.org/2007/opf" xmlns:dc="http://purl.org/dc/elements/1.1/" version="3.0">
        <metadata><dc:title>反脆弱</dc:title></metadata>
        <manifest>
          <item id="cover" href="cover.xhtml" media-type="application/xhtml+xml"/>
          <item id="front" href="front.xhtml" media-type="application/xhtml+xml"/>
          <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
          <item id="part1" href="part1.xhtml" media-type="application/xhtml+xml"/>
          <item id="ch1" href="ch1.xhtml" media-type="application/xhtml+xml"/>
        </manifest>
        <spine>
          <itemref idref="cover" linear="no"/>
          <itemref idref="front"/>
          <itemref idref="nav"/>
          <itemref idref="part1"/>
          <itemref idref="ch1"/>
        </spine>
      </package>`,
    );
    zip.file(
      "OEBPS/cover.xhtml",
      `<html><head><title>反脆弱</title></head><body><p>Cover page</p></body></html>`,
    );
    zip.file(
      "OEBPS/front.xhtml",
      `<html><head><title>反脆弱</title></head><body><p>Dedication page</p></body></html>`,
    );
    zip.file(
      "OEBPS/nav.xhtml",
      `<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
        <head><title>反脆弱</title></head>
        <body>
          <nav epub:type="toc">
            <ol>
              <li>
                <a href="part1.xhtml">第一冊 導讀</a>
                <ol>
                  <li><a href="ch1.xhtml">１ 達摩克里斯</a></li>
                </ol>
              </li>
            </ol>
          </nav>
        </body>
      </html>`,
    );
    zip.file(
      "OEBPS/part1.xhtml",
      `<html><head><title>反脆弱</title></head><body><p>Part 1 intro</p></body></html>`,
    );
    zip.file(
      "OEBPS/ch1.xhtml",
      `<html><head><title>反脆弱</title></head><body><p>Chapter 1 body</p></body></html>`,
    );

    const buf = await zip.generateAsync({ type: "arraybuffer" });
    const chapters = await parseEpubToChapters(buf);

    expect(chapters).toHaveLength(4);
    expect(chapters[0]).toMatchObject({ title: "", inToc: false });
    expect(chapters[1]).toMatchObject({ title: "", inToc: false });
    expect(chapters[2]).toMatchObject({ title: "第一冊 導讀", inToc: true, tocLevel: 0 });
    expect(chapters[3]).toMatchObject({ title: "１ 達摩克里斯", inToc: true, tocLevel: 1 });
  });

  it("extracts table blocks and footnote definitions/references without duplicating cell paragraphs", async () => {
    const zip = new JSZip();
    zip.file("mimetype", "application/epub+zip");
    zip.file(
      "META-INF/container.xml",
      `<?xml version="1.0"?><container version="1.0"><rootfiles><rootfile full-path="OEBPS/content.opf"/></rootfiles></container>`,
    );
    zip.file(
      "OEBPS/content.opf",
      `<?xml version="1.0"?><package><manifest>
        <item id="c1" href="ch1.xhtml" media-type="application/xhtml+xml"/>
      </manifest><spine>
        <itemref idref="c1"/>
      </spine></package>`,
    );
    zip.file(
      "OEBPS/ch1.xhtml",
      `<html xmlns:epub="http://www.idpf.org/2007/ops"><body>
        <h1>Tables &amp; Notes</h1>
        <p>Fragile systems break<a epub:type="noteref" href="#fn1">1</a> under stress.</p>
        <table>
          <thead><tr><th>Type</th><th>Response</th></tr></thead>
          <tbody><tr><td><p>Antifragile</p></td><td>Gains from disorder</td></tr></tbody>
        </table>
        <aside id="fn1" epub:type="footnote"><p>See Nassim Taleb, Chapter 1.</p></aside>
      </body></html>`,
    );

    const buf = await zip.generateAsync({ type: "arraybuffer" });
    const chapters = await parseEpubToChapters(buf);

    expect(chapters).toHaveLength(1);
    const ch = chapters[0]!;
    expect(ch.footnotes).toEqual({ fn1: "See Nassim Taleb, Chapter 1." });
    expect(ch.blocks).toEqual([
      {
        type: "paragraph",
        text: "Fragile systems break1 under stress.",
        runs: [
          { text: "Fragile systems break" },
          { text: "1", footnoteId: "fn1" },
          { text: " under stress." },
        ],
      },
      {
        type: "table",
        headers: ["Type", "Response"],
        rows: [["Antifragile", "Gains from disorder"]],
      },
    ]);
    expect(ch.text).toContain("Type");
    expect(ch.text).toContain("Gains from disorder");
  });

  it("extracts EPUB 3 and EPUB 2 metadata (title, author, cover Blob)", async () => {
    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

    // EPUB 3 properties="cover-image"
    const zip3 = new JSZip();
    zip3.file(
      "META-INF/container.xml",
      `<?xml version="1.0"?><container version="1.0"><rootfiles><rootfile full-path="OEBPS/content.opf"/></rootfiles></container>`,
    );
    zip3.file(
      "OEBPS/content.opf",
      `<?xml version="1.0"?><package xmlns:dc="http://purl.org/dc/elements/1.1/">
        <metadata><dc:title>反脆弱</dc:title><dc:creator>Nassim Taleb</dc:creator></metadata>
        <manifest><item id="cov" href="images/cover.png" media-type="image/png" properties="cover-image"/></manifest>
        <spine/>
      </package>`,
    );
    zip3.file("OEBPS/images/cover.png", pngBytes);

    const meta3 = await extractEpubMetadata(await zip3.generateAsync({ type: "arraybuffer" }));
    expect(meta3.title).toBe("反脆弱");
    expect(meta3.author).toBe("Nassim Taleb");
    expect(meta3.coverBlob).toBeInstanceOf(Blob);
    expect(meta3.coverBlob?.type).toBe("image/png");

    // EPUB 2 <meta name="cover" content="cover-id"/>
    const zip2 = new JSZip();
    zip2.file(
      "META-INF/container.xml",
      `<?xml version="1.0"?><container version="1.0"><rootfiles><rootfile full-path="content.opf"/></rootfiles></container>`,
    );
    zip2.file(
      "content.opf",
      `<?xml version="1.0"?><package xmlns:dc="http://purl.org/dc/elements/1.1/">
        <metadata><dc:title>Deep Work</dc:title><dc:creator>Cal Newport</dc:creator><meta name="cover" content="cover-img"/></metadata>
        <manifest><item id="cover-img" href="cover.jpg" media-type="image/jpeg"/></manifest>
        <spine/>
      </package>`,
    );
    zip2.file("cover.jpg", new Uint8Array([0xff, 0xd8, 0xff, 0xe0]));

    const meta2 = await extractEpubMetadata(await zip2.generateAsync({ type: "arraybuffer" }));
    expect(meta2.title).toBe("Deep Work");
    expect(meta2.author).toBe("Cal Newport");
    expect(meta2.coverBlob?.type).toBe("image/jpeg");
  });

  it("resolves cross-chapter endnote links and marks endnote paragraphs with isFootnote", async () => {
    const zip = new JSZip();
    zip.file("mimetype", "application/epub+zip");
    zip.file(
      "META-INF/container.xml",
      `<?xml version="1.0"?><container version="1.0"><rootfiles><rootfile full-path="OEBPS/content.opf"/></rootfiles></container>`,
    );
    zip.file(
      "OEBPS/content.opf",
      `<?xml version="1.0"?>
      <package xmlns="http://www.idpf.org/opf/2007/opf">
        <manifest>
          <item id="ch1" href="ch1.xhtml" media-type="application/xhtml+xml"/>
          <item id="notes" href="notes.xhtml" media-type="application/xhtml+xml"/>
        </manifest>
        <spine>
          <itemref idref="ch1"/>
          <itemref idref="notes"/>
        </spine>
      </package>`,
    );
    zip.file(
      "OEBPS/ch1.xhtml",
      `<html><body><h1>第一章</h1><p>核心觀念<a href="notes.xhtml#n1">[1]</a>與普通上標<sup>2</sup>。</p></body></html>`,
    );
    zip.file(
      "OEBPS/notes.xhtml",
      `<html><body><h1>注釋</h1><p id="n1">[1] 詳見塔雷伯原著第三章。</p></body></html>`,
    );

    const chapters = await parseEpubToChapters(await zip.generateAsync({ type: "arraybuffer" }));
    expect(chapters).toHaveLength(2);
    const ch1 = chapters[0]!;
    const notesCh = chapters[1]!;

    expect(ch1.footnotes?.["OEBPS/notes.xhtml#n1"]).toBe("[1] 詳見塔雷伯原著第三章。");
    expect(ch1.footnoteTargets?.["OEBPS/notes.xhtml#n1"]).toBe(notesCh.id);

    const para = ch1.blocks?.find((b) => b.type === "paragraph");
    expect(para && para.type === "paragraph" ? para.runs : []).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          text: "[1]",
          footnoteId: "OEBPS/notes.xhtml#n1",
          footnoteChapterId: notesCh.id,
        }),
        expect.objectContaining({ text: "2", sup: true }),
      ]),
    );

    const notePara = notesCh.blocks?.find((b) => b.type === "paragraph");
    expect(notePara && notePara.type === "paragraph" ? notePara.isFootnote : false).toBe(true);
  });
});
