import type { FastifyInstance } from "fastify";
import { z, ZodError } from "zod";
import { AtomicCardDraftSchema } from "@siftleaf/shared";
import type { AuthService } from "../services/auth.service.js";
import type { ExportService } from "../services/export.service.js";
import { createRequireAuth } from "./auth-guard.js";

const CreateTemplateBodySchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    mode: z.enum(["book_note", "atomic_card"]),
    templateBody: z.string().min(1),
    groupBy: z.enum(["chapter", "color"]).optional(),
    imagePathPrefix: z.string().min(1).max(200).optional(),
    isDefault: z.boolean().optional(),
  })
  .strict();

const UpdateTemplateBodySchema = CreateTemplateBodySchema.omit({ mode: true }).partial().strict();

const ExportBookBodySchema = z
  .object({
    mode: z.enum(["book_note", "atomic_card"]),
    groupBy: z.enum(["chapter", "color"]).optional(),
    templateId: z.string().min(1).optional(),
    cards: z.array(AtomicCardDraftSchema).optional(),
  })
  .strict();

export interface ExportRouteOptions {
  authService: AuthService;
  exportService: ExportService;
}

export async function registerExportRoutes(
  app: FastifyInstance,
  options: ExportRouteOptions,
): Promise<void> {
  const { authService, exportService } = options;
  const requireAuth = createRequireAuth(authService);

  app.get("/api/export-templates", { preHandler: requireAuth }, async (request) => {
    return exportService.listTemplates(request.currentUser!.id);
  });

  app.post("/api/export-templates", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const body = CreateTemplateBodySchema.parse(request.body);
      const created = await exportService.createTemplate(request.currentUser!.id, body);
      return reply.code(201).send(created);
    } catch (err) {
      if (err instanceof ZodError) {
        return reply.code(400).send({ error: "INVALID_INPUT", issues: err.issues });
      }
      throw err;
    }
  });

  app.patch<{ Params: { id: string } }>(
    "/api/export-templates/:id",
    { preHandler: requireAuth },
    async (request, reply) => {
      try {
        const patch = UpdateTemplateBodySchema.parse(request.body);
        const updated = await exportService.updateTemplate(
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
    "/api/export-templates/:id",
    { preHandler: requireAuth },
    async (request, reply) => {
      const deleted = await exportService.deleteTemplate(
        request.currentUser!.id,
        request.params.id,
      );
      if (!deleted) return reply.code(404).send({ error: "NOT_FOUND" });
      return reply.code(204).send();
    },
  );

  app.post<{ Params: { id: string } }>(
    "/api/books/:id/export",
    { preHandler: requireAuth },
    async (request, reply) => {
      try {
        const body = ExportBookBodySchema.parse(request.body);
        const result = await exportService.exportBook(
          request.currentUser!.id,
          request.params.id,
          body,
        );
        if (!result) return reply.code(404).send({ error: "BOOK_NOT_FOUND" });

        reply.header("Content-Type", result.contentType);
        reply.header("Content-Disposition", `attachment; filename="${result.filename}"`);
        return reply.code(200).send(result.body);
      } catch (err) {
        if (err instanceof ZodError) {
          return reply.code(400).send({ error: "INVALID_INPUT", issues: err.issues });
        }
        throw err;
      }
    },
  );
}
