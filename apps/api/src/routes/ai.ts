import { Readable } from "node:stream";
import type { FastifyInstance, FastifyReply } from "fastify";
import { z, ZodError } from "zod";
import {
  AiAssistInputSchema,
  AiSummarizeInputSchema,
  AiSynthesizeInputSchema,
  UpsertAiConfigInputSchema,
} from "@siftleaf/shared";
import type { StoragePort } from "../domain/ports.js";
import type { AnnotationService } from "../services/annotation.service.js";
import { AiError, type AiService } from "../services/ai.service.js";
import type { AuthService } from "../services/auth.service.js";
import { createRequireAuth } from "./auth-guard.js";

const OcrBodySchema = z
  .object({
    annotationId: z.string().min(1),
  })
  .strict();

const OcrPageBodySchema = z
  .object({
    imageBase64: z.string().min(10),
    mimeType: z.enum(["image/png", "image/jpeg", "image/webp"]).default("image/png"),
  })
  .strict();

export interface AiRouteOptions {
  authService: AuthService;
  aiService: AiService;
  annotationService: AnnotationService;
  storage: StoragePort;
}

async function sendSseStream(reply: FastifyReply, stream: AsyncIterable<string>): Promise<void> {
  // Peek first chunk before sending headers so AiError (e.g. 422 AI_NOT_CONFIGURED) propagates to route catch
  const iterator = stream[Symbol.asyncIterator]();
  const first = await iterator.next();

  async function* generateSseFrames(): AsyncGenerator<string> {
    if (!first.done) {
      yield `data: ${JSON.stringify({ delta: first.value })}\n\n`;
      while (true) {
        const next = await iterator.next();
        if (next.done) break;
        yield `data: ${JSON.stringify({ delta: next.value })}\n\n`;
      }
    }
    yield "data: [DONE]\n\n";
  }

  reply
    .code(200)
    .header("Content-Type", "text/event-stream; charset=utf-8")
    .header("Cache-Control", "no-cache")
    .header("Connection", "keep-alive")
    .send(Readable.from(generateSseFrames()));
}

export async function registerAiRoutes(
  app: FastifyInstance,
  options: AiRouteOptions,
): Promise<void> {
  const { authService, aiService, annotationService, storage } = options;
  const requireAuth = createRequireAuth(authService);

  app.get("/api/ai/config", { preHandler: requireAuth }, async (request) => {
    const config = await aiService.getConfig(request.currentUser!.id);
    if (!config) return { config: null };
    return config;
  });

  app.put("/api/ai/config", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const body = UpsertAiConfigInputSchema.parse(request.body);
      return await aiService.upsertConfig(request.currentUser!.id, body);
    } catch (err) {
      if (err instanceof ZodError) {
        return reply.code(400).send({ error: "INVALID_INPUT", issues: err.issues });
      }
      throw err;
    }
  });

  app.post("/api/ai/config/test", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const ok = await aiService.testConnection(request.currentUser!.id);
      return { ok };
    } catch (err) {
      if (err instanceof AiError) {
        return reply.code(err.statusCode).send({ error: err.code, message: err.message });
      }
      throw err;
    }
  });

  app.post("/api/ai/assist", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const body = AiAssistInputSchema.parse(request.body);
      const stream = aiService.streamAssist(request.currentUser!.id, body);
      await sendSseStream(reply, stream);
      return reply;
    } catch (err) {
      if (err instanceof ZodError) {
        return reply.code(400).send({ error: "INVALID_INPUT", issues: err.issues });
      }
      if (err instanceof AiError) {
        return reply.code(err.statusCode).send({ error: err.code, message: err.message });
      }
      throw err;
    }
  });

  app.post("/api/ai/summarize", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const body = AiSummarizeInputSchema.parse(request.body);
      const stream = aiService.streamSummarize(request.currentUser!.id, body);
      await sendSseStream(reply, stream);
      return reply;
    } catch (err) {
      if (err instanceof ZodError) {
        return reply.code(400).send({ error: "INVALID_INPUT", issues: err.issues });
      }
      if (err instanceof AiError) {
        return reply.code(err.statusCode).send({ error: err.code, message: err.message });
      }
      throw err;
    }
  });

  app.post("/api/ai/synthesize", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const body = AiSynthesizeInputSchema.parse(request.body);
      return await aiService.synthesize(request.currentUser!.id, body);
    } catch (err) {
      if (err instanceof ZodError) {
        return reply.code(400).send({ error: "INVALID_INPUT", issues: err.issues });
      }
      if (err instanceof AiError) {
        return reply.code(err.statusCode).send({ error: err.code, message: err.message });
      }
      throw err;
    }
  });

  app.post("/api/ai/ocr", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const { annotationId } = OcrBodySchema.parse(request.body);
      const record = await annotationService.getAnnotationImageRecord(
        request.currentUser!.id,
        annotationId,
      );
      if (!record) return reply.code(404).send({ error: "ANNOTATION_NOT_FOUND" });

      const obj = await storage.get(record.imageStorageKey);
      if (!obj) return reply.code(404).send({ error: "FILE_NOT_FOUND" });

      const result = await aiService.ocrImage(request.currentUser!.id, obj.body, obj.contentType);
      await annotationService.updateAnnotation(request.currentUser!.id, annotationId, {
        noteMarkdown: result.text,
      });
      return result;
    } catch (err) {
      if (err instanceof ZodError) {
        return reply.code(400).send({ error: "INVALID_INPUT", issues: err.issues });
      }
      if (err instanceof AiError) {
        return reply.code(err.statusCode).send({ error: err.code, message: err.message });
      }
      throw err;
    }
  });

  app.post("/api/ai/ocr-page", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const { imageBase64, mimeType } = OcrPageBodySchema.parse(request.body);
      const imageBuffer = Buffer.from(imageBase64, "base64");
      return await aiService.ocrImage(request.currentUser!.id, imageBuffer, mimeType);
    } catch (err) {
      if (err instanceof ZodError) {
        return reply.code(400).send({ error: "INVALID_INPUT", issues: err.issues });
      }
      if (err instanceof AiError) {
        return reply.code(err.statusCode).send({ error: err.code, message: err.message });
      }
      throw err;
    }
  });
}
