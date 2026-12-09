import { afterEach, describe, expect, it } from "vitest";
import JSZip from "jszip";
import { buildApp } from "../app.js";
import { createDatabase } from "../db/client.js";
import { initSchema } from "../db/migrate.js";
import { FakeOAuthVerifier } from "../infra/fake-oauth.js";
import { InMemoryStorage } from "../infra/in-memory-storage.js";

function extractCookie(setCookies: string | string[] | undefined): string {
  const list = Array.isArray(setCookies) ? setCookies : setCookies ? [setCookies] : [];
  return list
    .map((c) => c.split(";")[0]?.trim())
    .filter(Boolean)
    .join("; ");
}

function buildMultipart(filename: string, content: Buffer, fields: Record<string, string> = {}) {
  const boundary = "----SiftleafExportBoundary";
  const parts: Buffer[] = [];
  for (const [k, v] of Object.entries(fields)) {
    parts.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`,
        "utf8",
      ),
    );
  }
  parts.push(
    Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: application/octet-stream\r\n\r\n`,
      "utf8",
    ),
  );
  parts.push(content);
  parts.push(Buffer.from(`\r\n--${boundary}--\r\n`, "utf8"));
  return {
    payload: Buffer.concat(parts),
    headers: { "content-type": `multipart/form-data; boundary=${boundary}` },
  };
}

const PDF_BYTES = Buffer.from("%PDF-1.7\n1 0 obj\n<<>>\nendobj\n%%EOF\n", "ascii");
const PNG_BYTES = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01, 0x02, 0x03, 0x04,
]);

describe("M5 Obsidian Export & Templates API", () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()?.();
    }
  });

  async function setup() {
    const conn = createDatabase(":memory:");
    await initSchema(conn.client);
    const oauth = new FakeOAuthVerifier();
    const storage = new InMemoryStorage();
    const app = await buildApp({
      db: conn.db,
      oauth,
      storage,
      clock: { now: () => Date.UTC(2026, 11, 9, 0, 0, 0) },
    });
    cleanups.push(async () => {
      await app.close();
      conn.close();
    });

    const login = async (code: string, sub: string, email: string) => {
      oauth.registerCode(code, { googleSub: sub, email, name: email, avatarUrl: null });
      const start = await app.inject({ method: "GET", url: "/api/auth/google" });
      const state = new URL(start.headers.location ?? "").searchParams.get("state") ?? "";
      const cb = await app.inject({
        method: "GET",
        url: `/api/auth/google/callback?code=${code}&state=${state}`,
        headers: { cookie: extractCookie(start.headers["set-cookie"]) },
      });
      return extractCookie(cb.headers["set-cookie"]);
    };

    return { app, login };
  }

  it("supports custom export template CRUD with multi-tenant isolation", async () => {
    const { app, login } = await setup();
    const cookieA = await login("ca", "sub-a", "a@example.com");
    const cookieB = await login("cb", "sub-b", "b@example.com");

    const created = await app.inject({
      method: "POST",
      url: "/api/export-templates",
      headers: { cookie: cookieA },
      payload: {
        name: "My Finance Vault",
        mode: "book_note",
        templateBody: "# {{title}}\n{{highlights}}",
        groupBy: "color",
        imagePathPrefix: "assets/{{book_slug}}/",
      },
    });
    expect(created.statusCode).toBe(201);
    const tplId = (created.json() as { id: string }).id;

    // User A sees it, User B does not and cannot mutate it
    expect(
      (
        await app.inject({
          method: "GET",
          url: "/api/export-templates",
          headers: { cookie: cookieA },
        })
      ).json(),
    ).toHaveLength(1);
    expect(
      (
        await app.inject({
          method: "GET",
          url: "/api/export-templates",
          headers: { cookie: cookieB },
        })
      ).json(),
    ).toHaveLength(0);
    expect(
      (
        await app.inject({
          method: "PATCH",
          url: `/api/export-templates/${tplId}`,
          headers: { cookie: cookieB },
          payload: { name: "Hijacked" },
        })
      ).statusCode,
    ).toBe(404);
    expect(
      (
        await app.inject({
          method: "DELETE",
          url: `/api/export-templates/${tplId}`,
          headers: { cookie: cookieB },
        })
      ).statusCode,
    ).toBe(404);

    // User A updates and deletes
    const patched = await app.inject({
      method: "PATCH",
      url: `/api/export-templates/${tplId}`,
      headers: { cookie: cookieA },
      payload: { name: "Updated Vault" },
    });
    expect(patched.statusCode).toBe(200);
    expect(patched.json()).toMatchObject({ name: "Updated Vault" });

    expect(
      (
        await app.inject({
          method: "DELETE",
          url: `/api/export-templates/${tplId}`,
          headers: { cookie: cookieA },
        })
      ).statusCode,
    ).toBe(204);
  });

  it("exports Mode A (.md and .zip with consistent relative image paths) and Mode B (.zip atomic cards)", async () => {
    const { app, login } = await setup();
    const cookieA = await login("ca", "sub-a", "a@example.com");
    const cookieB = await login("cb", "sub-b", "b@example.com");

    const mpPdf = buildMultipart("quant.pdf", PDF_BYTES, {
      title: "Quant Edge",
      author: "E. Chan",
    });
    const bookRes = await app.inject({
      method: "POST",
      url: "/api/books",
      headers: { ...mpPdf.headers, cookie: cookieA },
      payload: mpPdf.payload,
    });
    const bookId = (bookRes.json() as { id: string }).id;

    // Highlight only -> Mode A returns plain .md
    await app.inject({
      method: "POST",
      url: `/api/books/${bookId}/annotations`,
      headers: { cookie: cookieA },
      payload: {
        colorKey: "yellow",
        chapterTitle: "Ch 1",
        location: "page:1",
        textQuote: "Risk first.",
        noteMarkdown: "Always size small.",
      },
    });

    const mdOnlyRes = await app.inject({
      method: "POST",
      url: `/api/books/${bookId}/export`,
      headers: { cookie: cookieA },
      payload: { mode: "book_note", groupBy: "chapter" },
    });
    expect(mdOnlyRes.statusCode).toBe(200);
    expect(mdOnlyRes.headers["content-type"]).toContain("text/markdown");
    expect(mdOnlyRes.body).toContain("Risk first.");

    // Add a PDF crop -> Mode A returns .zip containing quant-edge.md + assets/quant-edge/fig-01.png
    const mpCrop = buildMultipart("fig.png", PNG_BYTES, {
      page: "2",
      colorKey: "blue",
      chapterTitle: "Ch 2",
      noteMarkdown: "Drawdown chart",
      cropRect: JSON.stringify({ x: 0.1, y: 0.1, width: 0.4, height: 0.4 }),
    });
    await app.inject({
      method: "POST",
      url: `/api/books/${bookId}/annotations/crop`,
      headers: { ...mpCrop.headers, cookie: cookieA },
      payload: mpCrop.payload,
    });

    const zipARes = await app.inject({
      method: "POST",
      url: `/api/books/${bookId}/export`,
      headers: { cookie: cookieA },
      payload: { mode: "book_note", groupBy: "chapter" },
    });
    expect(zipARes.statusCode).toBe(200);
    expect(zipARes.headers["content-type"]).toContain("application/zip");

    const zipA = await JSZip.loadAsync(zipARes.rawPayload);
    const mdFile = zipA.file("quant-edge.md");
    const imgFile = zipA.file("assets/quant-edge/fig-01.png");
    expect(mdFile).not.toBeNull();
    expect(imgFile).not.toBeNull();
    const mdContent = await mdFile!.async("string");
    expect(mdContent).toContain("![](assets/quant-edge/fig-01.png)");
    const imgContent = await imgFile!.async("nodebuffer");
    expect(imgContent.equals(PNG_BYTES)).toBe(true);

    // Mode B: Atomic cards ZIP
    const zipBRes = await app.inject({
      method: "POST",
      url: `/api/books/${bookId}/export`,
      headers: { cookie: cookieA },
      payload: {
        mode: "atomic_card",
        cards: [
          {
            title: "Half-Kelly Sizing",
            tags: ["risk"],
            coreInsight: "Half-Kelly stabilizes equity curves.",
            relatedLinks: ["[[Finance & Trading]]"],
            source: "Quant Edge",
          },
          {
            title: "Stop Loss Discipline",
            tags: ["execution"],
            coreInsight: "Pre-define exits before entry.",
            relatedLinks: [],
            source: "Quant Edge",
          },
        ],
      },
    });
    expect(zipBRes.statusCode).toBe(200);
    expect(zipBRes.headers["content-type"]).toContain("application/zip");

    const zipB = await JSZip.loadAsync(zipBRes.rawPayload);
    const card1 = await zipB.file("half-kelly-sizing.md")?.async("string");
    const card2 = await zipB.file("stop-loss-discipline.md")?.async("string");
    expect(card1).toContain("## 核心觀點");
    expect(card1).toContain("## 延伸連結");
    expect(card1).toContain("## 來源");
    expect(card2).toContain("# Stop Loss Discipline");

    // Cross-tenant IDOR: User B cannot export User A's book
    const idorRes = await app.inject({
      method: "POST",
      url: `/api/books/${bookId}/export`,
      headers: { cookie: cookieB },
      payload: { mode: "book_note", groupBy: "chapter" },
    });
    expect(idorRes.statusCode).toBe(404);
  });
});
