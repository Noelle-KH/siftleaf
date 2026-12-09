import type { BookFormat } from "@siftleaf/shared";

export const MAX_BOOK_FILE_SIZE_BYTES = 100 * 1024 * 1024; // 100MB

export function detectBookFormat(buffer: Buffer): BookFormat | null {
  if (buffer.length >= 5 && buffer.subarray(0, 5).toString("ascii") === "%PDF-") {
    // Structural sanity check: must contain %%EOF marker and at least one PDF object / xref / Root
    const tail = buffer.subarray(Math.max(0, buffer.length - 1024)).toString("latin1");
    const head = buffer.subarray(0, Math.min(buffer.length, 4096)).toString("latin1");
    const hasEof = tail.includes("%%EOF");
    const hasStructure =
      head.includes("obj") || tail.includes("trailer") || tail.includes("startxref");
    if (hasEof && hasStructure) {
      return "pdf";
    }
    return null;
  }
  // EPUB is a ZIP archive starting with PK\x03\x04 and containing mimetype or META-INF/container.xml
  if (
    buffer.length >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    buffer[2] === 0x03 &&
    buffer[3] === 0x04
  ) {
    const sample = buffer.subarray(0, Math.min(buffer.length, 8192)).toString("latin1");
    if (sample.includes("mimetype") || sample.includes("META-INF/container.xml")) {
      return "epub";
    }
    return null;
  }
  return null;
}

export type BookValidationResult =
  | { ok: true; format: BookFormat }
  | { ok: false; statusCode: 400 | 413; error: "FILE_TOO_LARGE" | "INVALID_FILE_FORMAT" };

export function validateUploadedBook(
  buffer: Buffer,
  _filename: string,
  sizeBytes: number,
): BookValidationResult {
  if (sizeBytes > MAX_BOOK_FILE_SIZE_BYTES) {
    return { ok: false, statusCode: 413, error: "FILE_TOO_LARGE" };
  }
  const format = detectBookFormat(buffer);
  if (!format) {
    return { ok: false, statusCode: 400, error: "INVALID_FILE_FORMAT" };
  }
  return { ok: true, format };
}

export interface ByteRange {
  start: number;
  end: number;
}

export function parseHttpRange(rangeHeader: string, totalSize: number): ByteRange | null {
  if (!rangeHeader.startsWith("bytes=") || totalSize <= 0) {
    return null;
  }
  const spec = rangeHeader.slice("bytes=".length).split(",")[0]?.trim();
  if (!spec) return null;

  const dashIdx = spec.indexOf("-");
  if (dashIdx === -1) return null;

  const startStr = spec.slice(0, dashIdx).trim();
  const endStr = spec.slice(dashIdx + 1).trim();

  if (startStr === "") {
    // Suffix byte range: bytes=-N
    const suffixLength = Number(endStr);
    if (!Number.isInteger(suffixLength) || suffixLength <= 0) return null;
    const start = Math.max(0, totalSize - suffixLength);
    return { start, end: totalSize - 1 };
  }

  const start = Number(startStr);
  if (!Number.isInteger(start) || start < 0 || start >= totalSize) {
    return null;
  }

  if (endStr === "") {
    return { start, end: totalSize - 1 };
  }

  const requestedEnd = Number(endStr);
  if (!Number.isInteger(requestedEnd) || requestedEnd < start) {
    return null;
  }

  return { start, end: Math.min(requestedEnd, totalSize - 1) };
}

export function detectImageMime(buffer: Buffer): "image/png" | "image/jpeg" | "image/webp" | null {
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return "image/png";
  }
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}
