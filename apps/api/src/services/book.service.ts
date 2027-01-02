import { randomUUID } from "node:crypto";
import { and, asc, desc, eq } from "drizzle-orm";
import {
  UpdateBookInputSchema,
  UpdateProgressInputSchema,
  type Book,
  type BookFormat,
  type BookStatus,
  type UpdateBookInput,
  type UpdateProgressInput,
} from "@siftleaf/shared";
import type { AppDatabase } from "../db/client.js";
import { annotations, books, bookTags, tags } from "../db/schema.js";
import { SystemClock, type ClockPort, type StoragePort } from "../domain/ports.js";

export interface ListBooksFilter {
  status?: BookStatus;
  area?: string;
  tag?: string;
  format?: BookFormat;
  q?: string;
}

export class BookService {
  constructor(
    private readonly db: AppDatabase,
    private readonly storage: StoragePort,
    private readonly clock: ClockPort = SystemClock,
  ) {}

  private async loadTagsForBook(bookId: string): Promise<string[]> {
    const rows = await this.db
      .select({ name: tags.name })
      .from(bookTags)
      .innerJoin(tags, eq(bookTags.tagId, tags.id))
      .where(eq(bookTags.bookId, bookId))
      .orderBy(asc(tags.name));
    return rows.map((r) => r.name);
  }

  private async toBookDto(row: typeof books.$inferSelect): Promise<Book> {
    const tagNames = await this.loadTagsForBook(row.id);
    return {
      id: row.id,
      title: row.title,
      author: row.author,
      format: row.format,
      status: row.status,
      area: row.area,
      tags: tagNames,
      fileSizeBytes: row.fileSizeBytes,
      totalPages: row.totalPages,
      hasCover: Boolean(row.coverKey),
      isStarred: Boolean(row.isStarred),
      progressPercent: row.progressPercent,
      lastLocation: row.lastLocation,
      summaryMarkdown: row.summaryMarkdown,
      lastReadAt: row.lastReadAt,
      createdAt: row.createdAt,
    };
  }

  async uploadBook(
    userId: string,
    params: {
      title: string;
      author: string;
      format: BookFormat;
      content: Buffer;
      area?: string | null;
      tags?: string[];
      totalPages?: number | null;
      cover?: { content: Buffer; contentType: string } | null;
    },
  ): Promise<Book> {
    const id = randomUUID();
    const ext = params.format === "pdf" ? "pdf" : "epub";
    const contentType = params.format === "pdf" ? "application/pdf" : "application/epub+zip";
    const storageKey = `users/${userId}/books/${id}.${ext}`;
    const nowIso = new Date(this.clock.now()).toISOString();

    await this.storage.put(storageKey, params.content, contentType);

    let coverKey: string | null = null;
    if (params.cover && params.cover.content.length > 0) {
      const covExt =
        params.cover.contentType === "image/png"
          ? "png"
          : params.cover.contentType === "image/webp"
            ? "webp"
            : "jpg";
      coverKey = `users/${userId}/covers/${id}.${covExt}`;
      await this.storage.put(coverKey, params.cover.content, params.cover.contentType);
    }

    const cleanedArea = params.area?.trim() ? params.area.trim() : null;
    const totalPages =
      typeof params.totalPages === "number" &&
      Number.isInteger(params.totalPages) &&
      params.totalPages > 0
        ? params.totalPages
        : null;

    await this.db.insert(books).values({
      id,
      userId,
      title: params.title,
      author: params.author,
      format: params.format,
      status: "inbox",
      isStarred: 0,
      area: cleanedArea,
      storageKey,
      coverKey,
      fileSizeBytes: params.content.length,
      totalPages,
      progressPercent: 0,
      lastLocation: null,
      summaryMarkdown: null,
      lastReadAt: null,
      createdAt: nowIso,
    });

    if (params.tags && params.tags.length > 0) {
      await this.replaceBookTags(userId, id, params.tags);
    }

    const created = await this.getBook(userId, id);
    return created!;
  }

  async listBooks(userId: string, filter: ListBooksFilter = {}): Promise<Book[]> {
    const conditions = [eq(books.userId, userId)];
    if (filter.status) conditions.push(eq(books.status, filter.status));
    if (filter.area) conditions.push(eq(books.area, filter.area));
    if (filter.format) conditions.push(eq(books.format, filter.format));

    const rows = await this.db
      .select()
      .from(books)
      .where(and(...conditions))
      .orderBy(desc(books.lastReadAt), desc(books.createdAt));

    const dtos = await Promise.all(rows.map((r) => this.toBookDto(r)));

    const queryLower = filter.q?.trim().toLowerCase();
    return dtos.filter((book) => {
      if (filter.tag && !book.tags.includes(filter.tag)) {
        return false;
      }
      if (
        queryLower &&
        !book.title.toLowerCase().includes(queryLower) &&
        !book.author.toLowerCase().includes(queryLower)
      ) {
        return false;
      }
      return true;
    });
  }

  async getBook(userId: string, bookId: string): Promise<Book | null> {
    const rows = await this.db
      .select()
      .from(books)
      .where(and(eq(books.userId, userId), eq(books.id, bookId)))
      .limit(1);
    if (!rows[0]) return null;
    return this.toBookDto(rows[0]);
  }

  async getBookStorageRecord(
    userId: string,
    bookId: string,
  ): Promise<{ storageKey: string; format: BookFormat; fileSizeBytes: number } | null> {
    const rows = await this.db
      .select({
        storageKey: books.storageKey,
        format: books.format,
        fileSizeBytes: books.fileSizeBytes,
      })
      .from(books)
      .where(and(eq(books.userId, userId), eq(books.id, bookId)))
      .limit(1);
    return rows[0] ?? null;
  }

  async getBookCoverRecord(userId: string, bookId: string): Promise<{ coverKey: string } | null> {
    const rows = await this.db
      .select({ coverKey: books.coverKey })
      .from(books)
      .where(and(eq(books.userId, userId), eq(books.id, bookId)))
      .limit(1);
    const coverKey = rows[0]?.coverKey;
    return coverKey ? { coverKey } : null;
  }

  async updateBook(userId: string, bookId: string, input: UpdateBookInput): Promise<Book | null> {
    const validated = UpdateBookInputSchema.parse(input);
    const existing = await this.db
      .select()
      .from(books)
      .where(and(eq(books.userId, userId), eq(books.id, bookId)))
      .limit(1);
    if (!existing[0]) return null;

    const updates: Partial<typeof books.$inferInsert> = {};
    if (validated.title !== undefined) updates.title = validated.title;
    if (validated.author !== undefined) updates.author = validated.author;
    if (validated.status !== undefined) updates.status = validated.status;
    if (validated.area !== undefined) updates.area = validated.area;
    if (validated.isStarred !== undefined) updates.isStarred = validated.isStarred ? 1 : 0;
    if (validated.summaryMarkdown !== undefined) {
      updates.summaryMarkdown = validated.summaryMarkdown;
    }

    if (Object.keys(updates).length > 0) {
      await this.db
        .update(books)
        .set(updates)
        .where(and(eq(books.userId, userId), eq(books.id, bookId)));
    }

    if (validated.tags !== undefined) {
      await this.replaceBookTags(userId, bookId, validated.tags);
    }

    return this.getBook(userId, bookId);
  }

  private async replaceBookTags(userId: string, bookId: string, tagNames: string[]): Promise<void> {
    await this.db.delete(bookTags).where(eq(bookTags.bookId, bookId));
    const uniqueNames = [...new Set(tagNames.map((t) => t.trim()).filter(Boolean))];

    for (const name of uniqueNames) {
      const existingTag = await this.db
        .select()
        .from(tags)
        .where(and(eq(tags.userId, userId), eq(tags.name, name)))
        .limit(1);

      let tagId = existingTag[0]?.id;
      if (!tagId) {
        tagId = randomUUID();
        await this.db.insert(tags).values({ id: tagId, userId, name });
      }
      await this.db.insert(bookTags).values({ bookId, tagId });
    }
  }

  async updateProgress(
    userId: string,
    bookId: string,
    input: UpdateProgressInput,
  ): Promise<Book | null> {
    const validated = UpdateProgressInputSchema.parse(input);
    const existing = await this.db
      .select({ id: books.id })
      .from(books)
      .where(and(eq(books.userId, userId), eq(books.id, bookId)))
      .limit(1);
    if (!existing[0]) return null;

    const nowIso = new Date(this.clock.now()).toISOString();
    await this.db
      .update(books)
      .set({
        progressPercent: validated.progressPercent,
        lastLocation: validated.lastLocation.trim() ? validated.lastLocation : null,
        lastReadAt: nowIso,
      })
      .where(and(eq(books.userId, userId), eq(books.id, bookId)));

    return this.getBook(userId, bookId);
  }

  async deleteBook(userId: string, bookId: string): Promise<boolean> {
    const existing = await this.db
      .select({
        id: books.id,
        storageKey: books.storageKey,
        coverKey: books.coverKey,
      })
      .from(books)
      .where(and(eq(books.userId, userId), eq(books.id, bookId)))
      .limit(1);
    const row = existing[0];
    if (!row) return false;

    const cropRows = await this.db
      .select({ imageStorageKey: annotations.imageStorageKey })
      .from(annotations)
      .where(and(eq(annotations.userId, userId), eq(annotations.bookId, bookId)));

    await this.db.delete(books).where(and(eq(books.userId, userId), eq(books.id, bookId)));
    await this.storage.delete(row.storageKey);
    if (row.coverKey) {
      await this.storage.delete(row.coverKey);
    }
    for (const crop of cropRows) {
      if (crop.imageStorageKey) {
        await this.storage.delete(crop.imageStorageKey);
      }
    }
    return true;
  }
}
