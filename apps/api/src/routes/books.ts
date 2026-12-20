import type { FastifyInstance } from "fastify";
import { ZodError } from "zod";
import {
  BookFormatSchema,
  BookStatusSchema,
  UpdateBookInputSchema,
  UpdateProgressInputSchema,
} from "@siftleaf/shared";
import {
  detectImageMime,
  parseHttpRange,
  validateUploadedBook,
} from "../domain/file-validation.js";
import type { StoragePort } from "../domain/ports.js";
import type { AuthService } from "../services/auth.service.js";
import type { BookService } from "../services/book.service.js";
import { createRequireAuth } from "./auth-guard.js";

export interface BookRouteOptions {
  authService: AuthService;
  bookService: BookService;
  storage: StoragePort;
}

export async function registerBookRoutes(
  app: FastifyInstance,
  options: BookRouteOptions,
): Promise<void> {
  const { authService, bookService, storage } = options;
  const requireAuth = createRequireAuth(authService);

  app.get<{
    Querystring: { status?: string; area?: string; tag?: string; format?: string; q?: string };
  }>("/api/books", { preHandler: requireAuth }, async (request) => {
    const statusParsed = request.query.status
      ? BookStatusSchema.safeParse(request.query.status)
      : null;
    const formatParsed = request.query.format
      ? BookFormatSchema.safeParse(request.query.format)
      : null;

    return bookService.listBooks(request.currentUser!.id, {
      status: statusParsed?.success ? statusParsed.data : undefined,
      format: formatParsed?.success ? formatParsed.data : undefined,
      area: request.query.area || undefined,
      tag: request.query.tag || undefined,
      q: request.query.q || undefined,
    });
  });

  app.post("/api/books", { preHandler: requireAuth }, async (request, reply) => {
    const parts = request.parts();
    let fileBuffer: Buffer | null = null;
    let coverBuffer: Buffer | null = null;
    let filename = "untitled";
    let title = "";
    let author = "";
    let area = "";
    let tagsRaw = "";
    let totalPagesRaw = "";

    for await (const part of parts) {
      if (part.type === "file") {
        if (part.fieldname === "cover") {
          coverBuffer = await part.toBuffer();
        } else {
          filename = part.filename || filename;
          fileBuffer = await part.toBuffer();
        }
      } else if (part.fieldname === "title" && typeof part.value === "string") {
        title = part.value.trim();
      } else if (part.fieldname === "author" && typeof part.value === "string") {
        author = part.value.trim();
      } else if (part.fieldname === "area" && typeof part.value === "string") {
        area = part.value.trim();
      } else if (part.fieldname === "tags" && typeof part.value === "string") {
        tagsRaw = part.value.trim();
      } else if (part.fieldname === "totalPages" && typeof part.value === "string") {
        totalPagesRaw = part.value.trim();
      }
    }

    if (!fileBuffer) {
      return reply.code(400).send({ error: "MISSING_FILE" });
    }

    const validation = validateUploadedBook(fileBuffer, filename, fileBuffer.length);
    if (!validation.ok) {
      return reply.code(validation.statusCode).send({ error: validation.error });
    }

    let coverPayload: { content: Buffer; contentType: string } | null = null;
    if (coverBuffer && coverBuffer.length > 0) {
      if (coverBuffer.length > 5 * 1024 * 1024) {
        return reply.code(413).send({ error: "COVER_TOO_LARGE" });
      }
      const coverMime = detectImageMime(coverBuffer);
      if (coverMime) {
        coverPayload = { content: coverBuffer, contentType: coverMime };
      }
    }

    const parsedTotalPages = Number(totalPagesRaw);
    const totalPages =
      Number.isInteger(parsedTotalPages) && parsedTotalPages > 0 ? parsedTotalPages : null;

    let parsedTags: string[] = [];
    if (tagsRaw) {
      try {
        const maybeArr = JSON.parse(tagsRaw) as unknown;
        if (Array.isArray(maybeArr)) {
          parsedTags = maybeArr.filter((t): t is string => typeof t === "string");
        } else {
          parsedTags = tagsRaw.split(/[,，]/);
        }
      } catch {
        parsedTags = tagsRaw.split(/[,，]/);
      }
    }

    const derivedTitle = title || filename.replace(/\.(epub|pdf)$/i, "") || "Untitled";
    const created = await bookService.uploadBook(request.currentUser!.id, {
      title: derivedTitle,
      author,
      area: area || null,
      tags: parsedTags.map((t) => t.trim().replace(/^#+/, "")).filter(Boolean),
      format: validation.format,
      content: fileBuffer,
      totalPages,
      cover: coverPayload,
    });

    return reply.code(201).send(created);
  });

  app.get<{ Params: { id: string } }>(
    "/api/books/:id",
    { preHandler: requireAuth },
    async (request, reply) => {
      const book = await bookService.getBook(request.currentUser!.id, request.params.id);
      if (!book) return reply.code(404).send({ error: "NOT_FOUND" });
      return book;
    },
  );

  app.patch<{ Params: { id: string } }>(
    "/api/books/:id",
    { preHandler: requireAuth },
    async (request, reply) => {
      try {
        const patch = UpdateBookInputSchema.parse(request.body);
        const updated = await bookService.updateBook(
          request.currentUser!.id,
          request.params.id,
          patch,
        );
        if (!updated) return reply.code(404).send({ error: "NOT_FOUND" });
        return updated;
      } catch (err) {
        if (err instanceof ZodError) {
          return reply.code(400).send({ error: "INVALID_INPUT", issues: err.issues });
        }
        throw err;
      }
    },
  );

  app.delete<{ Params: { id: string } }>(
    "/api/books/:id",
    { preHandler: requireAuth },
    async (request, reply) => {
      const deleted = await bookService.deleteBook(request.currentUser!.id, request.params.id);
      if (!deleted) return reply.code(404).send({ error: "NOT_FOUND" });
      return reply.code(204).send();
    },
  );

  app.get<{ Params: { id: string } }>(
    "/api/books/:id/file",
    { preHandler: requireAuth },
    async (request, reply) => {
      const record = await bookService.getBookStorageRecord(
        request.currentUser!.id,
        request.params.id,
      );
      if (!record) return reply.code(404).send({ error: "NOT_FOUND" });

      const obj = await storage.get(record.storageKey);
      if (!obj) return reply.code(404).send({ error: "FILE_NOT_FOUND" });

      const contentType = record.format === "pdf" ? "application/pdf" : "application/epub+zip";
      reply.header("Accept-Ranges", "bytes");
      reply.header("Content-Type", contentType);

      const rangeHeader = request.headers.range;
      if (rangeHeader) {
        const range = parseHttpRange(rangeHeader, obj.size);
        if (!range) {
          reply.header("Content-Range", `bytes */${obj.size}`);
          return reply.code(416).send();
        }
        const chunk = await storage.getRange(record.storageKey, range.start, range.end);
        reply.header("Content-Range", `bytes ${range.start}-${range.end}/${obj.size}`);
        reply.header("Content-Length", String(range.end - range.start + 1));
        return reply.code(206).send(chunk);
      }

      reply.header("Content-Length", String(obj.size));
      return reply.code(200).send(obj.body);
    },
  );

  app.get<{ Params: { id: string } }>(
    "/api/books/:id/cover",
    { preHandler: requireAuth },
    async (request, reply) => {
      const record = await bookService.getBookCoverRecord(
        request.currentUser!.id,
        request.params.id,
      );
      if (!record) return reply.code(404).send({ error: "NOT_FOUND" });

      const obj = await storage.get(record.coverKey);
      if (!obj) return reply.code(404).send({ error: "COVER_NOT_FOUND" });

      reply.header("Content-Type", obj.contentType || "image/jpeg");
      reply.header("Cache-Control", "private, max-age=86400");
      reply.header("Content-Length", String(obj.size));
      return reply.code(200).send(obj.body);
    },
  );

  app.put<{ Params: { id: string } }>(
    "/api/books/:id/progress",
    { preHandler: requireAuth },
    async (request, reply) => {
      try {
        const payload = UpdateProgressInputSchema.parse(request.body);
        const updated = await bookService.updateProgress(
          request.currentUser!.id,
          request.params.id,
          payload,
        );
        if (!updated) return reply.code(404).send({ error: "NOT_FOUND" });
        return updated;
      } catch (err) {
        if (err instanceof ZodError) {
          return reply.code(400).send({ error: "INVALID_INPUT", issues: err.issues });
        }
        throw err;
      }
    },
  );
}
