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
  const boundary = "----SiftleafTestBoundary12345";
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

describe("M2 Books, Range Streaming & Reading Stats API", () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()?.();
    }
  });

  async function setup(nowMs = Date.UTC(2026, 11, 9, 10, 0, 0)) {
    const conn = createDatabase(":memory:");
    await initSchema(conn.client);
    const oauth = new FakeOAuthVerifier();
    const storage = new InMemoryStorage();
    const app = await buildApp({
      db: conn.db,
      oauth,
      storage,
      clock: { now: () => nowMs },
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

    return { app, storage, login, nowMs };
  }

  const pdfBytes = Buffer.from(
    "%PDF-1.7\n1 0 obj\n0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz\nendobj\n%%EOF\n",
    "ascii",
  );
  const epubBytes = Buffer.concat([
    Buffer.from([0x50, 0x4b, 0x03, 0x04]),
    Buffer.from("mimetypeapplication/epub+zip-sample-content", "ascii"),
  ]);

  it("uploads valid PDF/EPUB to Inbox, rejects forged magic bytes, and supports filtering + status transitions", async () => {
    const { app, login } = await setup();
    const cookieA = await login("ca", "sub-a", "a@example.com");

    // Reject forged file
    const forged = buildMultipart("evil.pdf", Buffer.from("NOT_A_PDF"));
    const forgedRes = await app.inject({
      method: "POST",
      url: "/api/books",
      headers: { ...forged.headers, cookie: cookieA },
      payload: forged.payload,
    });
    expect(forgedRes.statusCode).toBe(400);

    // Upload valid PDF
    const mpPdf = buildMultipart("Quantitative-Trading.pdf", pdfBytes, {
      title: "Quantitative Trading",
      author: "Ernest Chan",
    });
    const uploadPdf = await app.inject({
      method: "POST",
      url: "/api/books",
      headers: { ...mpPdf.headers, cookie: cookieA },
      payload: mpPdf.payload,
    });
    expect(uploadPdf.statusCode).toBe(201);
    const bookPdf = uploadPdf.json() as {
      id: string;
      status: string;
      format: string;
      isStarred?: boolean;
    };
    expect(bookPdf.status).toBe("inbox");
    expect(bookPdf.isStarred).toBe(false);

    // Toggle star on bookPdf and verify persistence
    const starRes = await app.inject({
      method: "PATCH",
      url: `/api/books/${bookPdf.id}`,
      headers: { cookie: cookieA },
      payload: { isStarred: true },
    });
    expect(starRes.statusCode).toBe(200);
    expect((starRes.json() as { isStarred?: boolean }).isStarred).toBe(true);
    expect(bookPdf.format).toBe("pdf");

    // Upload valid EPUB
    const mpEpub = buildMultipart("Deep-Work.epub", epubBytes, {
      title: "Deep Work",
      author: "Cal Newport",
    });
    const uploadEpub = await app.inject({
      method: "POST",
      url: "/api/books",
      headers: { ...mpEpub.headers, cookie: cookieA },
      payload: mpEpub.payload,
    });
    expect(uploadEpub.statusCode).toBe(201);

    // Update status Inbox -> Later, set area & tags
    const patchRes = await app.inject({
      method: "PATCH",
      url: `/api/books/${bookPdf.id}`,
      headers: { cookie: cookieA },
      payload: {
        status: "later",
        area: "Finance & Trading",
        tags: ["quant", "strategy"],
        summaryMarkdown: "## Summary\nGreat book.",
      },
    });
    expect(patchRes.statusCode).toBe(200);
    expect(patchRes.json()).toMatchObject({
      status: "later",
      area: "Finance & Trading",
      tags: ["quant", "strategy"],
    });

    // Multi-dimensional filters: status=later & tag=quant & format=pdf & q=Quantitative
    const filtered = await app.inject({
      method: "GET",
      url: "/api/books?status=later&tag=quant&format=pdf&q=Quantitative",
      headers: { cookie: cookieA },
    });
    expect(filtered.statusCode).toBe(200);
    const list = filtered.json() as Array<{ id: string }>;
    expect(list).toHaveLength(1);
    expect(list[0]?.id).toBe(bookPdf.id);
  });

  it("streams book files with 206 Partial Content, enforces cross-tenant IDOR isolation, and cleans storage on delete", async () => {
    const { app, storage, login } = await setup();
    const cookieA = await login("ca", "sub-a", "a@example.com");
    const cookieB = await login("cb", "sub-b", "b@example.com");

    const mpPdf = buildMultipart("sample.pdf", pdfBytes, { title: "Sample PDF" });
    const created = await app.inject({
      method: "POST",
      url: "/api/books",
      headers: { ...mpPdf.headers, cookie: cookieA },
      payload: mpPdf.payload,
    });
    const { id } = created.json() as { id: string };
    expect(storage.size()).toBe(1);

    // HTTP Range request (206 Partial Content)
    const rangeRes = await app.inject({
      method: "GET",
      url: `/api/books/${id}/file`,
      headers: { cookie: cookieA, range: "bytes=0-9" },
    });
    expect(rangeRes.statusCode).toBe(206);
    expect(rangeRes.headers["accept-ranges"]).toBe("bytes");
    expect(rangeRes.headers["content-range"]).toBe(`bytes 0-9/${pdfBytes.length}`);
    expect(rangeRes.rawPayload.toString("ascii")).toBe(pdfBytes.subarray(0, 10).toString("ascii"));

    // User B IDOR attempts -> all 404
    expect(
      (await app.inject({ method: "GET", url: `/api/books/${id}`, headers: { cookie: cookieB } }))
        .statusCode,
    ).toBe(404);
    expect(
      (
        await app.inject({
          method: "GET",
          url: `/api/books/${id}/file`,
          headers: { cookie: cookieB },
        })
      ).statusCode,
    ).toBe(404);
    expect(
      (
        await app.inject({
          method: "PATCH",
          url: `/api/books/${id}`,
          headers: { cookie: cookieB },
          payload: { status: "archive" },
        })
      ).statusCode,
    ).toBe(404);
    expect(
      (
        await app.inject({
          method: "DELETE",
          url: `/api/books/${id}`,
          headers: { cookie: cookieB },
        })
      ).statusCode,
    ).toBe(404);

    // User A deletes book -> storage object is removed
    const delRes = await app.inject({
      method: "DELETE",
      url: `/api/books/${id}`,
      headers: { cookie: cookieA },
    });
    expect(delRes.statusCode).toBe(204);
    expect(storage.size()).toBe(0);
  });

  it("tracks reading progress and aggregates today/week/month/total reading stats", async () => {
    const { app, login, nowMs } = await setup();
    const cookieA = await login("ca", "sub-a", "a@example.com");

    const mpPdf = buildMultipart("stats.pdf", pdfBytes, { title: "Stats Book" });
    const created = await app.inject({
      method: "POST",
      url: "/api/books",
      headers: { ...mpPdf.headers, cookie: cookieA },
      payload: mpPdf.payload,
    });
    const { id } = created.json() as { id: string };

    // Progress update & manual completion / reset
    const progRes = await app.inject({
      method: "PUT",
      url: `/api/books/${id}/progress`,
      headers: { cookie: cookieA },
      payload: { progressPercent: 100, lastLocation: "page:120" },
    });
    expect(progRes.statusCode).toBe(200);
    expect(progRes.json()).toMatchObject({ progressPercent: 100, lastLocation: "page:120" });

    const resetRes = await app.inject({
      method: "PUT",
      url: `/api/books/${id}/progress`,
      headers: { cookie: cookieA },
      payload: { progressPercent: 0, lastLocation: "" },
    });
    expect(resetRes.statusCode).toBe(200);
    expect(resetRes.json()).toMatchObject({ progressPercent: 0, lastLocation: null });

    const completeRes = await app.inject({
      method: "PUT",
      url: `/api/books/${id}/progress`,
      headers: { cookie: cookieA },
      payload: { progressPercent: 100, lastLocation: "manual:completed" },
    });
    expect(completeRes.statusCode).toBe(200);
    expect(completeRes.json()).toMatchObject({
      progressPercent: 100,
      lastLocation: "manual:completed",
    });

    // Record sessions: today (300s), 3 days ago (600s), 20 days ago (900s), 60 days ago (1200s)
    const dayMs = 24 * 60 * 60 * 1000;
    const sessionsPayload = [
      { startedAt: nowMs - 300_000, endedAt: nowMs, durationSeconds: 300 },
      { startedAt: nowMs - 3 * dayMs, endedAt: nowMs - 3 * dayMs + 600_000, durationSeconds: 600 },
      {
        startedAt: nowMs - 20 * dayMs,
        endedAt: nowMs - 20 * dayMs + 900_000,
        durationSeconds: 900,
      },
      {
        startedAt: nowMs - 60 * dayMs,
        endedAt: nowMs - 60 * dayMs + 1200_000,
        durationSeconds: 1200,
      },
    ];

    for (const s of sessionsPayload) {
      const res = await app.inject({
        method: "POST",
        url: "/api/reading-sessions",
        headers: { cookie: cookieA },
        payload: { bookId: id, ...s },
      });
      expect(res.statusCode).toBe(201);
    }

    const statsRes = await app.inject({
      method: "GET",
      url: "/api/stats?range=month",
      headers: { cookie: cookieA },
    });
    expect(statsRes.statusCode).toBe(200);
    expect(statsRes.json()).toEqual({
      todaySeconds: 300,
      weekSeconds: 900,
      monthSeconds: 1800,
      totalSeconds: 3000,
      completedBooksCount: 1,
      totalBooksCount: 1,
    });
  });

  it("handles full file 200 download, 416 invalid range, and 400/404 validation errors", async () => {
    const { app, login } = await setup();
    const cookieA = await login("ca", "sub-a", "a@example.com");
    const cookieB = await login("cb", "sub-b", "b@example.com");

    const mpPdf = buildMultipart("edge.pdf", pdfBytes, { title: "Edge Case Book" });
    const created = await app.inject({
      method: "POST",
      url: "/api/books",
      headers: { ...mpPdf.headers, cookie: cookieA },
      payload: mpPdf.payload,
    });
    const { id } = created.json() as { id: string };

    // Full file download (200 OK)
    const fullRes = await app.inject({
      method: "GET",
      url: `/api/books/${id}/file`,
      headers: { cookie: cookieA },
    });
    expect(fullRes.statusCode).toBe(200);
    expect(fullRes.rawPayload.length).toBe(pdfBytes.length);

    // Unsatisfiable range -> 416
    const badRange = await app.inject({
      method: "GET",
      url: `/api/books/${id}/file`,
      headers: { cookie: cookieA, range: "bytes=9999-10000" },
    });
    expect(badRange.statusCode).toBe(416);

    // Invalid progress & invalid patch -> 400
    expect(
      (
        await app.inject({
          method: "PUT",
          url: `/api/books/${id}/progress`,
          headers: { cookie: cookieA },
          payload: { progressPercent: 150, lastLocation: "p1" },
        })
      ).statusCode,
    ).toBe(400);

    expect(
      (
        await app.inject({
          method: "PATCH",
          url: `/api/books/${id}`,
          headers: { cookie: cookieA },
          payload: { status: "invalid-status" },
        })
      ).statusCode,
    ).toBe(400);

    // Cross-tenant reading session on User A's book -> 404, invalid body -> 400
    expect(
      (
        await app.inject({
          method: "POST",
          url: "/api/reading-sessions",
          headers: { cookie: cookieB },
          payload: { bookId: id, startedAt: 1000, endedAt: 2000, durationSeconds: 10 },
        })
      ).statusCode,
    ).toBe(404);

    expect(
      (
        await app.inject({
          method: "POST",
          url: "/api/reading-sessions",
          headers: { cookie: cookieA },
          payload: { bookId: id, startedAt: 1000, endedAt: 2000, durationSeconds: -5 },
        })
      ).statusCode,
    ).toBe(400);
  });

  it("stores optional cover image and totalPages on upload, enforces tenant IDOR on GET /cover, and deletes cover with book", async () => {
    const { app, storage, login } = await setup();
    const cookieA = await login("ca-cov", "sub-a-cov", "a-cov@example.com");
    const cookieB = await login("cb-cov", "sub-b-cov", "b-cov@example.com");

    const pngCover = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    ]);
    const boundary = "----SiftleafCoverBoundary999";
    const payload = Buffer.concat([
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="title"\r\n\r\nAntifragile\r\n` +
          `--${boundary}\r\nContent-Disposition: form-data; name="totalPages"\r\n\r\n240\r\n` +
          `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="antifragile.epub"\r\nContent-Type: application/epub+zip\r\n\r\n`,
        "utf8",
      ),
      epubBytes,
      Buffer.from(
        `\r\n--${boundary}\r\nContent-Disposition: form-data; name="cover"; filename="cover.png"\r\nContent-Type: image/png\r\n\r\n`,
        "utf8",
      ),
      pngCover,
      Buffer.from(`\r\n--${boundary}--\r\n`, "utf8"),
    ]);

    const uploadRes = await app.inject({
      method: "POST",
      url: "/api/books",
      headers: {
        "content-type": `multipart/form-data; boundary=${boundary}`,
        cookie: cookieA,
      },
      payload,
    });
    expect(uploadRes.statusCode).toBe(201);
    const created = uploadRes.json() as {
      id: string;
      hasCover?: boolean;
      totalPages: number | null;
    };
    expect(created.hasCover).toBe(true);
    expect(created.totalPages).toBe(240);

    // Owner gets cover with private cache header
    const coverRes = await app.inject({
      method: "GET",
      url: `/api/books/${created.id}/cover`,
      headers: { cookie: cookieA },
    });
    expect(coverRes.statusCode).toBe(200);
    expect(coverRes.headers["content-type"]).toBe("image/png");
    expect(coverRes.headers["cache-control"]).toContain("private");
    expect(coverRes.rawPayload.equals(pngCover)).toBe(true);

    // Tenant B cannot access User A's cover
    const idorRes = await app.inject({
      method: "GET",
      url: `/api/books/${created.id}/cover`,
      headers: { cookie: cookieB },
    });
    expect(idorRes.statusCode).toBe(404);

    // Book without cover returns 404 on /cover
    const noCoverMp = buildMultipart("plain.pdf", pdfBytes, { title: "No Cover" });
    const noCoverUpload = await app.inject({
      method: "POST",
      url: "/api/books",
      headers: { ...noCoverMp.headers, cookie: cookieA },
      payload: noCoverMp.payload,
    });
    const noCoverBook = noCoverUpload.json() as { id: string };
    expect(
      (
        await app.inject({
          method: "GET",
          url: `/api/books/${noCoverBook.id}/cover`,
          headers: { cookie: cookieA },
        })
      ).statusCode,
    ).toBe(404);

    // Deleting book cleans up both book file and cover from storage
    expect(storage.size()).toBe(3); // 2 books + 1 cover
    const delRes = await app.inject({
      method: "DELETE",
      url: `/api/books/${created.id}`,
      headers: { cookie: cookieA },
    });
    expect(delRes.statusCode).toBe(204);
    expect(storage.size()).toBe(1); // only noCoverBook remains
  });
});
