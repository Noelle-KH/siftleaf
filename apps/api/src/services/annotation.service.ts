import { randomUUID } from "node:crypto";
import { and, asc, desc, eq } from "drizzle-orm";
import type { BookFormat, HighlightColorKey } from "@siftleaf/shared";
import type { AppDatabase } from "../db/client.js";
import { annotations, books } from "../db/schema.js";
import { SystemClock, type ClockPort, type StoragePort } from "../domain/ports.js";

export interface AnnotationRecord {
  id: string;
  bookId: string;
  type: "highlight" | "pdf_crop";
  colorKey: HighlightColorKey;
  chapterTitle: string | null;
  location: string;
  textQuote: string | null;
  textPrefix: string | null;
  textSuffix: string | null;
  cropRectJson: string | null;
  imageStorageKey: string | null;
  noteMarkdown: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface GlobalAnnotationRecord extends AnnotationRecord {
  bookTitle: string;
  bookFormat: BookFormat;
}

export class AnnotationService {
  constructor(
    private readonly db: AppDatabase,
    private readonly storage: StoragePort,
    private readonly clock: ClockPort = SystemClock,
  ) {}

  private toDto(row: typeof annotations.$inferSelect): AnnotationRecord {
    return {
      id: row.id,
      bookId: row.bookId,
      type: row.type,
      colorKey: row.colorKey,
      chapterTitle: row.chapterTitle,
      location: row.location,
      textQuote: row.textQuote,
      textPrefix: row.textPrefix,
      textSuffix: row.textSuffix,
      cropRectJson: row.cropRectJson,
      imageStorageKey: row.imageStorageKey,
      noteMarkdown: row.noteMarkdown,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }

  private async verifyBookOwnership(userId: string, bookId: string): Promise<boolean> {
    const rows = await this.db
      .select({ id: books.id })
      .from(books)
      .where(and(eq(books.userId, userId), eq(books.id, bookId)))
      .limit(1);
    return Boolean(rows[0]);
  }

  async listAnnotations(userId: string, bookId: string): Promise<AnnotationRecord[] | null> {
    if (!(await this.verifyBookOwnership(userId, bookId))) return null;
    const rows = await this.db
      .select()
      .from(annotations)
      .where(and(eq(annotations.userId, userId), eq(annotations.bookId, bookId)))
      .orderBy(asc(annotations.createdAt));
    return rows.map((r) => this.toDto(r));
  }

  async searchAnnotations(
    userId: string,
    filter: { q?: string; color?: HighlightColorKey } = {},
  ): Promise<GlobalAnnotationRecord[]> {
    const conditions = [eq(annotations.userId, userId), eq(books.userId, userId)];
    if (filter.color) {
      conditions.push(eq(annotations.colorKey, filter.color));
    }

    const rows = await this.db
      .select({
        annotation: annotations,
        bookTitle: books.title,
        bookFormat: books.format,
      })
      .from(annotations)
      .innerJoin(books, eq(annotations.bookId, books.id))
      .where(and(...conditions))
      .orderBy(desc(annotations.createdAt));

    const q = filter.q?.trim().toLowerCase();
    return rows
      .filter((row) => {
        if (!q) return true;
        return (
          (row.annotation.textQuote ?? "").toLowerCase().includes(q) ||
          (row.annotation.noteMarkdown ?? "").toLowerCase().includes(q) ||
          (row.annotation.chapterTitle ?? "").toLowerCase().includes(q) ||
          row.bookTitle.toLowerCase().includes(q)
        );
      })
      .map((row) => ({
        ...this.toDto(row.annotation),
        bookTitle: row.bookTitle,
        bookFormat: row.bookFormat,
      }));
  }

  async createHighlight(
    userId: string,
    bookId: string,
    params: {
      colorKey: HighlightColorKey;
      chapterTitle?: string | null;
      location: string;
      textQuote: string;
      textPrefix?: string | null;
      textSuffix?: string | null;
      noteMarkdown?: string | null;
    },
  ): Promise<AnnotationRecord | null> {
    if (!(await this.verifyBookOwnership(userId, bookId))) return null;

    const id = randomUUID();
    const nowIso = new Date(this.clock.now()).toISOString();
    await this.db.insert(annotations).values({
      id,
      userId,
      bookId,
      type: "highlight",
      colorKey: params.colorKey,
      chapterTitle: params.chapterTitle ?? null,
      location: params.location,
      textQuote: params.textQuote,
      textPrefix: params.textPrefix ?? null,
      textSuffix: params.textSuffix ?? null,
      cropRectJson: null,
      imageStorageKey: null,
      noteMarkdown: params.noteMarkdown ?? null,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    const rows = await this.db
      .select()
      .from(annotations)
      .where(and(eq(annotations.userId, userId), eq(annotations.id, id)))
      .limit(1);
    return this.toDto(rows[0]!);
  }

  async createPdfCrop(
    userId: string,
    bookId: string,
    params: {
      page: string;
      colorKey: HighlightColorKey;
      chapterTitle?: string | null;
      cropRectJson: string;
      noteMarkdown?: string | null;
      imageBuffer: Buffer;
      contentType: "image/png" | "image/jpeg" | "image/webp";
    },
  ): Promise<AnnotationRecord | null> {
    if (!(await this.verifyBookOwnership(userId, bookId))) return null;

    const id = randomUUID();
    const ext =
      params.contentType === "image/jpeg"
        ? "jpg"
        : params.contentType === "image/webp"
          ? "webp"
          : "png";
    const imageStorageKey = `users/${userId}/crops/${id}.${ext}`;
    const nowIso = new Date(this.clock.now()).toISOString();

    await this.storage.put(imageStorageKey, params.imageBuffer, params.contentType);

    await this.db.insert(annotations).values({
      id,
      userId,
      bookId,
      type: "pdf_crop",
      colorKey: params.colorKey,
      chapterTitle: params.chapterTitle ?? null,
      location: `page:${params.page}`,
      textQuote: null,
      textPrefix: null,
      textSuffix: null,
      cropRectJson: params.cropRectJson,
      imageStorageKey,
      noteMarkdown: params.noteMarkdown ?? null,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    const rows = await this.db
      .select()
      .from(annotations)
      .where(and(eq(annotations.userId, userId), eq(annotations.id, id)))
      .limit(1);
    return this.toDto(rows[0]!);
  }

  async updateAnnotation(
    userId: string,
    annotationId: string,
    patch: { colorKey?: HighlightColorKey; noteMarkdown?: string | null },
  ): Promise<AnnotationRecord | null> {
    const existing = await this.db
      .select()
      .from(annotations)
      .where(and(eq(annotations.userId, userId), eq(annotations.id, annotationId)))
      .limit(1);
    if (!existing[0]) return null;

    const nowIso = new Date(this.clock.now()).toISOString();
    await this.db
      .update(annotations)
      .set({
        ...(patch.colorKey !== undefined ? { colorKey: patch.colorKey } : {}),
        ...(patch.noteMarkdown !== undefined ? { noteMarkdown: patch.noteMarkdown } : {}),
        updatedAt: nowIso,
      })
      .where(and(eq(annotations.userId, userId), eq(annotations.id, annotationId)));

    const rows = await this.db
      .select()
      .from(annotations)
      .where(and(eq(annotations.userId, userId), eq(annotations.id, annotationId)))
      .limit(1);
    return this.toDto(rows[0]!);
  }

  async deleteAnnotation(userId: string, annotationId: string): Promise<boolean> {
    const existing = await this.db
      .select({ id: annotations.id, imageStorageKey: annotations.imageStorageKey })
      .from(annotations)
      .where(and(eq(annotations.userId, userId), eq(annotations.id, annotationId)))
      .limit(1);
    const row = existing[0];
    if (!row) return false;

    await this.db
      .delete(annotations)
      .where(and(eq(annotations.userId, userId), eq(annotations.id, annotationId)));

    if (row.imageStorageKey) {
      await this.storage.delete(row.imageStorageKey);
    }
    return true;
  }

  async getAnnotationImageRecord(
    userId: string,
    annotationId: string,
  ): Promise<{ imageStorageKey: string } | null> {
    const rows = await this.db
      .select({ imageStorageKey: annotations.imageStorageKey })
      .from(annotations)
      .where(and(eq(annotations.userId, userId), eq(annotations.id, annotationId)))
      .limit(1);
    const key = rows[0]?.imageStorageKey;
    return key ? { imageStorageKey: key } : null;
  }
}
