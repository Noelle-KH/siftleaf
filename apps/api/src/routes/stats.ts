import type { FastifyInstance } from "fastify";
import { ZodError } from "zod";
import { RecordReadingSessionInputSchema } from "@siftleaf/shared";
import type { AuthService } from "../services/auth.service.js";
import type { StatsService } from "../services/stats.service.js";
import { createRequireAuth } from "./auth-guard.js";

export interface StatsRouteOptions {
  authService: AuthService;
  statsService: StatsService;
}

export async function registerStatsRoutes(
  app: FastifyInstance,
  options: StatsRouteOptions,
): Promise<void> {
  const { authService, statsService } = options;
  const requireAuth = createRequireAuth(authService);

  app.post("/api/reading-sessions", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const payload = RecordReadingSessionInputSchema.parse(request.body);
      const created = await statsService.recordSession(request.currentUser!.id, payload);
      if (!created) return reply.code(404).send({ error: "BOOK_NOT_FOUND" });
      return reply.code(201).send(created);
    } catch (err) {
      if (err instanceof ZodError) {
        return reply.code(400).send({ error: "INVALID_INPUT", issues: err.issues });
      }
      throw err;
    }
  });

  app.get("/api/stats", { preHandler: requireAuth }, async (request) => {
    return statsService.getStats(request.currentUser!.id);
  });

  app.get("/api/stats/ai-usage", { preHandler: requireAuth }, async (request) => {
    return statsService.getAiUsageStats(request.currentUser!.id);
  });
}
