import { afterEach, describe, expect, it } from "vitest";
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
  const boundary = "----SiftleafCropBoundary";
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

// Valid 1x1 PNG magic bytes header + minimal payload
const PNG_BYTES = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);
const PDF_BYTES = Buffer.from("%PDF-1.7\n1 0 obj\n<<>>\nendobj\n%%EOF\n", "ascii");

describe("M3 PDF Crop Annotations API", () => {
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
    const app = await buildApp({ db: conn.db, oauth, storage });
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

    return { app, storage, login };
  }

  it("uploads a valid PNG PDF crop, rejects non-image files, protects image against IDOR, and deletes crops with book", async () => {
    const { app, storage, login } = await setup();
    const cookieA = await login("ca", "sub-a", "a@example.com");
    const cookieB = await login("cb", "sub-b", "b@example.com");

    const mpPdf = buildMultipart("chart.pdf", PDF_BYTES, { title: "Charts" });
    const bookRes = await app.inject({
      method: "POST",
      url: "/api/books",
      headers: { ...mpPdf.headers, cookie: cookieA },
      payload: mpPdf.payload,
    });
    const bookId = (bookRes.json() as { id: string }).id;

    // Reject non-image upload
    const badCrop = buildMultipart("fake.png", Buffer.from("not-an-image"), {
      page: "3",
      colorKey: "yellow",
      cropRect: JSON.stringify({ x: 0.1, y: 0.2, width: 0.5, height: 0.3 }),
    });
    const badRes = await app.inject({
      method: "POST",
      url: `/api/books/${bookId}/annotations/crop`,
      headers: { ...badCrop.headers, cookie: cookieA },
      payload: badCrop.payload,
    });
    expect(badRes.statusCode).toBe(400);

    // Upload valid PNG crop
    const goodCrop = buildMultipart("fig-01.png", PNG_BYTES, {
      page: "3",
      colorKey: "blue",
      chapterTitle: "Chapter 3",
      noteMarkdown: "Important yield curve chart",
      cropRect: JSON.stringify({ x: 0.1, y: 0.2, width: 0.5, height: 0.3 }),
    });
    const goodRes = await app.inject({
      method: "POST",
      url: `/api/books/${bookId}/annotations/crop`,
      headers: { ...goodCrop.headers, cookie: cookieA },
      payload: goodCrop.payload,
    });
    expect(goodRes.statusCode).toBe(201);
    const created = goodRes.json() as { id: string; type: string; imageStorageKey: string };
    expect(created.type).toBe("pdf_crop");
    expect(created.imageStorageKey).toContain("crops/");
    expect(storage.size()).toBe(2); // 1 pdf + 1 crop png

    // Owner can read image
    const imgResA = await app.inject({
      method: "GET",
      url: `/api/annotations/${created.id}/image`,
      headers: { cookie: cookieA },
    });
    expect(imgResA.statusCode).toBe(200);
    expect(imgResA.headers["content-type"]).toBe("image/png");
    expect(imgResA.rawPayload.equals(PNG_BYTES)).toBe(true);

    // User B cannot read User A's crop image (IDOR -> 404)
    const imgResB = await app.inject({
      method: "GET",
      url: `/api/annotations/${created.id}/image`,
      headers: { cookie: cookieB },
    });
    expect(imgResB.statusCode).toBe(404);

    // Deleting book cleans up BOTH the book file and its crop image from storage
    const delBook = await app.inject({
      method: "DELETE",
      url: `/api/books/${bookId}`,
      headers: { cookie: cookieA },
    });
    expect(delBook.statusCode).toBe(204);
    expect(storage.size()).toBe(0);
  });

  it("supports highlight CRUD (create, list, update color/note, delete) with multi-tenant IDOR isolation", async () => {
    const { app, login } = await setup();
    const cookieA = await login("ca", "sub-a", "a@example.com");
    const cookieB = await login("cb", "sub-b", "b@example.com");

    const mpPdf = buildMultipart("notes.pdf", PDF_BYTES, { title: "Notes Book" });
    const bookRes = await app.inject({
      method: "POST",
      url: "/api/books",
      headers: { ...mpPdf.headers, cookie: cookieA },
      payload: mpPdf.payload,
    });
    const bookId = (bookRes.json() as { id: string }).id;

    // Create highlight
    const createRes = await app.inject({
      method: "POST",
      url: `/api/books/${bookId}/annotations`,
      headers: { cookie: cookieA },
      payload: {
        colorKey: "yellow",
        chapterTitle: "Ch 1",
        location: "cfi:/6/2",
        textQuote: "Compounding requires patience.",
        noteMarkdown: "Initial thought",
      },
    });
    expect(createRes.statusCode).toBe(201);
    const annId = (createRes.json() as { id: string }).id;

    // List highlights
    const listRes = await app.inject({
      method: "GET",
      url: `/api/books/${bookId}/annotations`,
      headers: { cookie: cookieA },
    });
    expect(listRes.statusCode).toBe(200);
    expect(listRes.json()).toHaveLength(1);

    // User B cannot list, patch, or delete User A's annotations
    expect(
      (
        await app.inject({
          method: "GET",
          url: `/api/books/${bookId}/annotations`,
          headers: { cookie: cookieB },
        })
      ).statusCode,
    ).toBe(404);
    expect(
      (
        await app.inject({
          method: "PATCH",
          url: `/api/annotations/${annId}`,
          headers: { cookie: cookieB },
          payload: { colorKey: "coral" },
        })
      ).statusCode,
    ).toBe(404);
    expect(
      (
        await app.inject({
          method: "DELETE",
          url: `/api/annotations/${annId}`,
          headers: { cookie: cookieB },
        })
      ).statusCode,
    ).toBe(404);

    // User A updates and deletes highlight
    const patchRes = await app.inject({
      method: "PATCH",
      url: `/api/annotations/${annId}`,
      headers: { cookie: cookieA },
      payload: { colorKey: "green", noteMarkdown: "Updated reflection" },
    });
    expect(patchRes.statusCode).toBe(200);
    expect(patchRes.json()).toMatchObject({
      colorKey: "green",
      noteMarkdown: "Updated reflection",
    });

    const delRes = await app.inject({
      method: "DELETE",
      url: `/api/annotations/${annId}`,
      headers: { cookie: cookieA },
    });
    expect(delRes.statusCode).toBe(204);
  });
});
