import type { Book, BookFormat } from "@siftleaf/shared";

export const MAX_UPLOAD_FILE_BYTES = 100 * 1024 * 1024;
export const UPLOAD_CONCURRENCY = 2;

export type UploadItemStatus = "pending" | "uploading" | "success" | "error" | "invalid";

export interface DuplicateMatch {
  bookId: string;
  bookTitle: string;
  reason: "title" | "size_and_format";
}

export interface UploadQueueItem {
  id: string;
  file: File;
  format: BookFormat | null;
  title: string;
  titleEdited: boolean;
  author: string;
  coverBlob: Blob | null;
  totalPages: number | null;
  status: UploadItemStatus;
  progressPercent: number;
  error: string | null;
}

export function detectBookFormatFromName(filename: string): BookFormat | null {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".epub")) return "epub";
  if (lower.endsWith(".pdf")) return "pdf";
  return null;
}

export function deriveTitleFromFilename(filename: string): string {
  return filename.replace(/\.(epub|pdf)$/i, "") || "Untitled";
}

export function validateQueuedFile(
  file: File,
  existingQueue: readonly UploadQueueItem[],
): { ok: true; format: BookFormat } | { ok: false; error: string } {
  const format = detectBookFormatFromName(file.name);
  if (!format) {
    return { ok: false, error: "不支援的格式，僅支援 .epub 或 .pdf" };
  }
  if (file.size > MAX_UPLOAD_FILE_BYTES) {
    return { ok: false, error: "檔案超過 100MB 上限" };
  }
  const duplicatedInQueue = existingQueue.some(
    (item) => item.file.name === file.name && item.file.size === file.size,
  );
  if (duplicatedInQueue) {
    return { ok: false, error: "已在佇列中（重複檔案）" };
  }
  return { ok: true, format };
}

export function findExistingBookDuplicate(
  candidate: { title: string; format: BookFormat | null; fileSizeBytes: number },
  existingBooks: readonly Pick<Book, "id" | "title" | "format" | "fileSizeBytes">[],
): DuplicateMatch | null {
  const normalizedTitle = candidate.title.trim().toLowerCase();
  if (normalizedTitle) {
    const titleMatch = existingBooks.find((b) => b.title.trim().toLowerCase() === normalizedTitle);
    if (titleMatch) {
      return {
        bookId: titleMatch.id,
        bookTitle: titleMatch.title,
        reason: "title",
      };
    }
  }

  if (candidate.format && candidate.fileSizeBytes > 0) {
    const sizeMatch = existingBooks.find(
      (b) =>
        b.format === candidate.format &&
        b.fileSizeBytes > 0 &&
        b.fileSizeBytes === candidate.fileSizeBytes,
    );
    if (sizeMatch) {
      return {
        bookId: sizeMatch.id,
        bookTitle: sizeMatch.title,
        reason: "size_and_format",
      };
    }
  }

  return null;
}

export async function runWithConcurrency<T>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T) => Promise<void>,
): Promise<void> {
  if (items.length === 0) return;
  const limit = Math.max(1, Math.min(concurrency, items.length));
  let cursor = 0;

  async function next(): Promise<void> {
    while (cursor < items.length) {
      const idx = cursor;
      cursor += 1;
      const item = items[idx]!;
      try {
        await worker(item);
      } catch {
        // Individual task errors are handled inside worker so remaining tasks continue.
      }
    }
  }

  await Promise.all(Array.from({ length: limit }, () => next()));
}
