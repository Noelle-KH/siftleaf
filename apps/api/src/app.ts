import Fastify, { type FastifyInstance } from "fastify";
import type { AppDatabase } from "./db/client.js";
import { registerHealthRoutes } from "./routes/health.js";

export interface AppDependencies {
  db: AppDatabase;
  logger?: boolean;
}

export async function buildApp(deps: AppDependencies): Promise<FastifyInstance> {
  const app = Fastify({
    logger: deps.logger ?? false,
  });

  await registerHealthRoutes(app);

  return app;
}
