import Fastify, { type FastifyInstance } from "fastify";
import cookie from "@fastify/cookie";
import type { AppDatabase } from "./db/client.js";
import { SystemClock, type ClockPort, type OAuthVerifierPort } from "./domain/ports.js";
import { FakeOAuthVerifier } from "./infra/fake-oauth.js";
import { registerAuthRoutes } from "./routes/auth.js";
import { registerHealthRoutes } from "./routes/health.js";
import { registerPreferencesRoutes } from "./routes/preferences.js";
import { AuthService } from "./services/auth.service.js";
import { PreferencesService } from "./services/preferences.service.js";

export interface AppDependencies {
  db: AppDatabase;
  oauth?: OAuthVerifierPort;
  clock?: ClockPort;
  appOrigin?: string;
  isProduction?: boolean;
  logger?: boolean;
}

export async function buildApp(deps: AppDependencies): Promise<FastifyInstance> {
  const app = Fastify({
    logger: deps.logger ?? false,
  });

  await app.register(cookie);

  const authService = new AuthService(
    deps.db,
    deps.oauth ?? new FakeOAuthVerifier(),
    deps.clock ?? SystemClock,
  );
  const preferencesService = new PreferencesService(deps.db);

  await registerHealthRoutes(app);
  await registerAuthRoutes(app, {
    authService,
    appOrigin: deps.appOrigin ?? "http://localhost:5173",
    isProduction: deps.isProduction ?? false,
  });
  await registerPreferencesRoutes(app, {
    authService,
    preferencesService,
  });

  return app;
}
