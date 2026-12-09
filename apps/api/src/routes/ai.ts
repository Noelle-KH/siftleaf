import type { FastifyInstance, FastifyReply } from "fastify";
import { ZodError } from "zod";
import {
  AiAssistInputSchema,
  AiSummarizeInputSchema,
  AiSynthesizeInputSchema,
  UpsertAiConfigInputSchema,
} from "@siftleaf/shared";
import { AiError, type AiService } from "../services/ai.service.js";
import type { AuthService } from "../services/auth.service.js";
import { createRequireAuth } from "./auth-guard.js";

export interface AiRouteOptions {
  authService: AuthService;
  aiService: AiService;
}

async function sendSseStream(reply: FastifyReply, stream: AsyncIterable<string>): Promise<void> {
  const chunks: string[] = [];
  for await (const delta of stream) {
    chunks.push(`data: ${JSON.stringify({ delta })}\n\n`);
  }
  chunks.push("data: [DONE]\n\n");

  reply
    .code(200)
    .header("Content-Type", "text/event-stream; charset=utf-8")
    .header("Cache-Control", "no-cache")
    .send(chunks.join(""));
}

export async function registerAiRoutes(
  app: FastifyInstance,
  options: AiRouteOptions,
): Promise<void> {
  const { authService, aiService } = options;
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
}
