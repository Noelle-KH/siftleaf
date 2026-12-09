import type { FastifyInstance } from "fastify";
import { ZodError } from "zod";
import { UpdatePreferencesInputSchema } from "@siftleaf/shared";
import type { AuthService } from "../services/auth.service.js";
import type { PreferencesService } from "../services/preferences.service.js";
import { createRequireAuth } from "./auth-guard.js";

export interface PreferencesRouteOptions {
  authService: AuthService;
  preferencesService: PreferencesService;
}

export async function registerPreferencesRoutes(
  app: FastifyInstance,
  options: PreferencesRouteOptions,
): Promise<void> {
  const { authService, preferencesService } = options;
  const requireAuth = createRequireAuth(authService);

  app.get("/api/preferences", { preHandler: requireAuth }, async (request) => {
    return preferencesService.getPreferences(request.currentUser!.id);
  });

  app.patch("/api/preferences", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const patch = UpdatePreferencesInputSchema.parse(request.body);
      const updated = await preferencesService.updatePreferences(request.currentUser!.id, patch);
      return updated;
    } catch (err) {
      if (err instanceof ZodError) {
        return reply.code(400).send({
          error: "INVALID_INPUT",
          issues: err.issues,
        });
      }
      throw err;
    }
  });
}
