import { describe, expect, it } from "vitest";
import {
  detectBookFormat,
  detectImageMime,
  MAX_BOOK_FILE_SIZE_BYTES,
  parseHttpRange,
  validateUploadedBook,
} from "./file-validation.js";

describe("file-validation (Magic Bytes, size limit, HTTP Range)", () => {
  const validPdf = Buffer.from("%PDF-1.7\n1 0 obj\n<<>>\nendobj\n%%EOF\n", "ascii");
  const brokenPdf = Buffer.from("%PDF-1.7\n1 0 obj\n<<>>\nendobj\n", "ascii"); // missing %%EOF
  const validEpub = Buffer.concat([
    Buffer.from([0x50, 0x4b, 0x03, 0x04]),
    Buffer.from("mimetypeapplication/epub+zip", "ascii"),
  ]);

  it("detects valid PDF and EPUB magic bytes and rejects forged or structurally broken files", () => {
    expect(detectBookFormat(validPdf)).toBe("pdf");
    expect(detectBookFormat(brokenPdf)).toBeNull();
    expect(detectBookFormat(validEpub)).toBe("epub");
    expect(detectBookFormat(Buffer.from("<html>not a book</html>"))).toBeNull();
    expect(detectBookFormat(Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x00, 0x00]))).toBeNull();
  });

  it("validates upload size limit (<= 100MB) and magic bytes", () => {
    expect(validateUploadedBook(validPdf, "book.pdf", validPdf.length)).toEqual({
      ok: true,
      format: "pdf",
    });

    expect(validateUploadedBook(validPdf, "huge.pdf", MAX_BOOK_FILE_SIZE_BYTES + 1)).toEqual({
      ok: false,
      statusCode: 413,
      error: "FILE_TOO_LARGE",
    });

    expect(validateUploadedBook(Buffer.from("fake pdf"), "fake.pdf", 8)).toEqual({
      ok: false,
      statusCode: 400,
      error: "INVALID_FILE_FORMAT",
    });
  });

  it("parses valid HTTP Range headers and rejects unsatisfiable ranges", () => {
    expect(parseHttpRange("bytes=0-9", 100)).toEqual({ start: 0, end: 9 });
    expect(parseHttpRange("bytes=90-", 100)).toEqual({ start: 90, end: 99 });
    expect(parseHttpRange("bytes=-10", 100)).toEqual({ start: 90, end: 99 });
    expect(parseHttpRange("bytes=0-500", 100)).toEqual({ start: 0, end: 99 });

    expect(parseHttpRange("bytes=100-120", 100)).toBeNull();
    expect(parseHttpRange("bytes=50-20", 100)).toBeNull();
    expect(parseHttpRange("items=0-5", 100)).toBeNull();
  });

  it("detects PNG, JPEG, and WebP magic bytes and rejects non-images", () => {
    expect(detectImageMime(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe(
      "image/png",
    );
    expect(detectImageMime(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(detectImageMime(Buffer.from("RIFF1234WEBP", "ascii"))).toBe("image/webp");
    expect(detectImageMime(Buffer.from("plain text"))).toBeNull();
  });
});
