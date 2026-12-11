import type { FastifyInstance } from "fastify";
import { z, ZodError } from "zod";
import { HighlightColorKeySchema } from "@siftleaf/shared";
import { detectImageMime } from "../domain/file-validation.js";
import type { StoragePort } from "../domain/ports.js";
import type { AnnotationService } from "../services/annotation.service.js";
import type { AuthService } from "../services/auth.service.js";
import { createRequireAuth } from "./auth-guard.js";

const CreateHighlightBodySchema = z
  .object({
    colorKey: HighlightColorKeySchema,
    chapterTitle: z.string().max(200).nullable().optional(),
    location: z.string().min(1).max(1000),
    textQuote: z.string().min(1).max(10_000),
    textPrefix: z.string().max(500).nullable().optional(),
    textSuffix: z.string().max(500).nullable().optional(),
    noteMarkdown: z.string().max(20_000).nullable().optional(),
  })
  .strict();

const UpdateAnnotationBodySchema = z
  .object({
    colorKey: HighlightColorKeySchema.optional(),
    noteMarkdown: z.string().max(20_000).nullable().optional(),
  })
  .strict();

export interface AnnotationRouteOptions {
  authService: AuthService;
  annotationService: AnnotationService;
  storage: StoragePort;
}

export async function registerAnnotationRoutes(
  app: FastifyInstance,
  options: AnnotationRouteOptions,
): Promise<void> {
  const { authService, annotationService, storage } = options;
  const requireAuth = createRequireAuth(authService);

  app.get<{ Querystring: { q?: string; color?: string } }>(
    "/api/annotations",
    { preHandler: requireAuth },
    async (request) => {
      const colorParsed = request.query.color
        ? HighlightColorKeySchema.safeParse(request.query.color)
        : null;
      return annotationService.searchAnnotations(request.currentUser!.id, {
        q: request.query.q || undefined,
        color: colorParsed?.success ? colorParsed.data : undefined,
      });
    },
  );

  app.get<{ Params: { id: string } }>(
    "/api/books/:id/annotations",
    { preHandler: requireAuth },
    async (request, reply) => {
      const items = await annotationService.listAnnotations(
        request.currentUser!.id,
        request.params.id,
      );
      if (!items) return reply.code(404).send({ error: "BOOK_NOT_FOUND" });
      return items;
    },
  );

  app.post<{ Params: { id: string } }>(
    "/api/books/:id/annotations",
    { preHandler: requireAuth },
    async (request, reply) => {
      try {
        const body = CreateHighlightBodySchema.parse(request.body);
        const created = await annotationService.createHighlight(
          request.currentUser!.id,
          request.params.id,
          body,
        );
        if (!created) return reply.code(404).send({ error: "BOOK_NOT_FOUND" });
        return reply.code(201).send(created);
      } catch (err) {
        if (err instanceof ZodError) {
          return reply.code(400).send({ error: "INVALID_INPUT", issues: err.issues });
        }
        throw err;
      }
    },
  );

  app.post<{ Params: { id: string } }>(
    "/api/books/:id/annotations/crop",
    { preHandler: requireAuth },
    async (request, reply) => {
      const parts = request.parts();
      let imageBuffer: Buffer | null = null;
      let page = "1";
      let colorKeyRaw = "yellow";
      let chapterTitle: string | null = null;
      let cropRectJson = "{}";
      let noteMarkdown: string | null = null;

      for await (const part of parts) {
        if (part.type === "file") {
          imageBuffer = await part.toBuffer();
        } else if (typeof part.value === "string") {
          if (part.fieldname === "page") page = part.value;
          else if (part.fieldname === "colorKey") colorKeyRaw = part.value;
          else if (part.fieldname === "chapterTitle") chapterTitle = part.value;
          else if (part.fieldname === "cropRect") cropRectJson = part.value;
          else if (part.fieldname === "noteMarkdown") noteMarkdown = part.value;
        }
      }

      if (!imageBuffer) {
        return reply.code(400).send({ error: "MISSING_IMAGE" });
      }
      const mime = detectImageMime(imageBuffer);
      if (!mime) {
        return reply.code(400).send({ error: "INVALID_IMAGE_FORMAT" });
      }

      const colorParsed = HighlightColorKeySchema.safeParse(colorKeyRaw);
      if (!colorParsed.success) {
        return reply.code(400).send({ error: "INVALID_COLOR_KEY" });
      }

      const created = await annotationService.createPdfCrop(
        request.currentUser!.id,
        request.params.id,
        {
          page,
          colorKey: colorParsed.data,
          chapterTitle,
          cropRectJson,
          noteMarkdown,
          imageBuffer,
          contentType: mime,
        },
      );
      if (!created) return reply.code(404).send({ error: "BOOK_NOT_FOUND" });
      return reply.code(201).send(created);
    },
  );

  app.patch<{ Params: { id: string } }>(
    "/api/annotations/:id",
    { preHandler: requireAuth },
    async (request, reply) => {
      try {
        const patch = UpdateAnnotationBodySchema.parse(request.body);
        const updated = await annotationService.updateAnnotation(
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
    "/api/annotations/:id",
    { preHandler: requireAuth },
    async (request, reply) => {
      const deleted = await annotationService.deleteAnnotation(
        request.currentUser!.id,
        request.params.id,
      );
      if (!deleted) return reply.code(404).send({ error: "NOT_FOUND" });
      return reply.code(204).send();
    },
  );

  app.get<{ Params: { id: string } }>(
    "/api/annotations/:id/image",
    { preHandler: requireAuth },
    async (request, reply) => {
      const record = await annotationService.getAnnotationImageRecord(
        request.currentUser!.id,
        request.params.id,
      );
      if (!record) return reply.code(404).send({ error: "NOT_FOUND" });

      const obj = await storage.get(record.imageStorageKey);
      if (!obj) return reply.code(404).send({ error: "FILE_NOT_FOUND" });

      reply.header("Content-Type", obj.contentType);
      reply.header("Content-Length", String(obj.size));
      return reply.code(200).send(obj.body);
    },
  );
}
