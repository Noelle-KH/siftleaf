import { describe, expect, it } from "vitest";
import {
  MAX_UPLOAD_FILE_BYTES,
  UPLOAD_CONCURRENCY,
  detectBookFormatFromName,
  deriveTitleFromFilename,
  findExistingBookDuplicate,
  runWithConcurrency,
  validateQueuedFile,
  type UploadQueueItem,
} from "./uploadQueue";

function makeFile(name: string, sizeBytes = 1024, type = "application/pdf"): File {
  const file = new File(["x"], name, { type });
  if (sizeBytes !== 1) {
    Object.defineProperty(file, "size", { value: sizeBytes });
  }
  return file;
}

describe("uploadQueue utilities", () => {
  it("exposes expected constants and filename helpers", () => {
    expect(MAX_UPLOAD_FILE_BYTES).toBe(100 * 1024 * 1024);
    expect(UPLOAD_CONCURRENCY).toBe(2);
    expect(detectBookFormatFromName("Book.EPUB")).toBe("epub");
    expect(detectBookFormatFromName("Report.pdf")).toBe("pdf");
    expect(detectBookFormatFromName("Notes.txt")).toBeNull();
    expect(deriveTitleFromFilename("Deep-Work.epub")).toBe("Deep-Work");
    expect(deriveTitleFromFilename("Quant.PDF")).toBe("Quant");
  });

  it("validates file extension, 100MB limit, and in-queue duplicates", () => {
    const existingQueue: UploadQueueItem[] = [
      {
        id: "q1",
        file: makeFile("Alpha.pdf", 2048),
        format: "pdf",
        title: "Alpha",
        titleEdited: false,
        author: "",
        coverBlob: null,
        totalPages: null,
        status: "pending",
        progressPercent: 0,
        error: null,
      },
    ];

    expect(validateQueuedFile(makeFile("Beta.epub", 4096), existingQueue)).toEqual({
      ok: true,
      format: "epub",
    });

    const badExt = validateQueuedFile(makeFile("notes.txt", 512), existingQueue);
    expect(badExt.ok).toBe(false);
    if (!badExt.ok) {
      expect(badExt.error).toMatch(/\.epub|\.pdf/i);
    }

    const tooBig = validateQueuedFile(
      makeFile("Huge.pdf", MAX_UPLOAD_FILE_BYTES + 1),
      existingQueue,
    );
    expect(tooBig.ok).toBe(false);
    if (!tooBig.ok) {
      expect(tooBig.error).toMatch(/100MB/i);
    }

    const dupInQueue = validateQueuedFile(makeFile("Alpha.pdf", 2048), existingQueue);
    expect(dupInQueue.ok).toBe(false);
    if (!dupInQueue.ok) {
      expect(dupInQueue.error).toMatch(/重複/);
    }
  });

  it("detects duplicates against existing library books by title or format + size", () => {
    const library = [
      {
        id: "b1",
        title: "Deep Work",
        format: "epub" as const,
        fileSizeBytes: 512000,
      },
      {
        id: "b2",
        title: "Zero Size Legacy",
        format: "pdf" as const,
        fileSizeBytes: 0,
      },
    ];

    expect(
      findExistingBookDuplicate(
        { title: "  deep work ", format: "pdf", fileSizeBytes: 12345 },
        library,
      ),
    ).toEqual({
      bookId: "b1",
      bookTitle: "Deep Work",
      reason: "title",
    });

    expect(
      findExistingBookDuplicate(
        { title: "Renamed Copy", format: "epub", fileSizeBytes: 512000 },
        library,
      ),
    ).toEqual({
      bookId: "b1",
      bookTitle: "Deep Work",
      reason: "size_and_format",
    });

    expect(
      findExistingBookDuplicate(
        { title: "Completely New", format: "pdf", fileSizeBytes: 0 },
        library,
      ),
    ).toBeNull();
  });

  it("runs tasks with bounded concurrency and continues even when some tasks reject", async () => {
    let active = 0;
    let maxActive = 0;
    const completed: number[] = [];

    await runWithConcurrency([1, 2, 3, 4, 5], 2, async (item) => {
      active += 1;
      maxActive = Math.max(maxActive, active);
      await new Promise((r) => setTimeout(r, 15));
      active -= 1;
      if (item === 3) {
        throw new Error("boom");
      }
      completed.push(item);
    });

    expect(maxActive).toBe(2);
    expect(completed.sort()).toEqual([1, 2, 4, 5]);
  });
});
