import Fastify, { type FastifyInstance } from "fastify";
import cookie from "@fastify/cookie";
import multipart from "@fastify/multipart";
import type { AppDatabase } from "./db/client.js";
import { MAX_BOOK_FILE_SIZE_BYTES } from "./domain/file-validation.js";
import {
  ByokQuotaGuard,
  SystemClock,
  type AiProviderPort,
  type ClockPort,
  type OAuthVerifierPort,
  type QuotaGuardPort,
  type StoragePort,
} from "./domain/ports.js";
import { FakeAiProvider } from "./infra/fake-ai-provider.js";
import { FakeOAuthVerifier } from "./infra/fake-oauth.js";
import { InMemoryStorage } from "./infra/in-memory-storage.js";
import { registerAiRoutes } from "./routes/ai.js";
import { registerAnnotationRoutes } from "./routes/annotations.js";
import { registerAuthRoutes } from "./routes/auth.js";
import { registerBookRoutes } from "./routes/books.js";
import { registerExportRoutes } from "./routes/export.js";
import { registerHealthRoutes } from "./routes/health.js";
import { registerPreferencesRoutes } from "./routes/preferences.js";
import { registerStatsRoutes } from "./routes/stats.js";
import { AiService } from "./services/ai.service.js";
import { AnnotationService } from "./services/annotation.service.js";
import { AuthService } from "./services/auth.service.js";
import { BookService } from "./services/book.service.js";
import { ExportService } from "./services/export.service.js";
import { PreferencesService } from "./services/preferences.service.js";
import { StatsService } from "./services/stats.service.js";

export interface AppDependencies {
  db: AppDatabase;
  oauth?: OAuthVerifierPort;
  storage?: StoragePort;
  aiProvider?: AiProviderPort;
  quotaGuard?: QuotaGuardPort;
  masterEncryptionKey?: string;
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
  await app.register(multipart, {
    limits: {
      fileSize: MAX_BOOK_FILE_SIZE_BYTES + 1024 * 1024, // allow handler to return clean 413
      files: 1,
    },
  });

  const allowedOrigin = (deps.appOrigin ?? "http://localhost:5173").replace(/\/+$/, "");
  app.addHook("onRequest", async (request, reply) => {
    const reqOrigin = request.headers.origin;
    if (reqOrigin && reqOrigin === allowedOrigin) {
      reply.header("Access-Control-Allow-Origin", allowedOrigin);
      reply.header("Access-Control-Allow-Credentials", "true");
      reply.header("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
      reply.header("Access-Control-Allow-Headers", "Content-Type,Authorization,Range");
      reply.header(
        "Access-Control-Expose-Headers",
        "Content-Range,Accept-Ranges,Content-Length,Content-Disposition",
      );
      reply.header("Vary", "Origin");
    }
    if (request.method === "OPTIONS") {
      return reply.code(204).send();
    }
  });

  const clock = deps.clock ?? SystemClock;
  const storage = deps.storage ?? new InMemoryStorage();
  const authService = new AuthService(deps.db, deps.oauth ?? new FakeOAuthVerifier(), clock);
  const preferencesService = new PreferencesService(deps.db);
  const bookService = new BookService(deps.db, storage, clock);
  const statsService = new StatsService(deps.db, clock);
  const annotationService = new AnnotationService(deps.db, storage, clock);
  const aiService = new AiService(
    deps.db,
    deps.aiProvider ?? new FakeAiProvider(),
    deps.masterEncryptionKey ?? process.env.MASTER_ENCRYPTION_KEY ?? "0".repeat(64),
    deps.quotaGuard ?? ByokQuotaGuard,
    clock,
  );

  const exportService = new ExportService(
    deps.db,
    bookService,
    annotationService,
    preferencesService,
    storage,
    clock,
  );

  await registerHealthRoutes(app);
  await registerAuthRoutes(app, {
    authService,
    appOrigin: deps.appOrigin ?? "http://localhost:5173",
    isProduction: deps.isProduction ?? false,
  });
  await registerPreferencesRoutes(app, { authService, preferencesService });
  await registerBookRoutes(app, { authService, bookService, storage });
  await registerStatsRoutes(app, { authService, statsService });
  await registerAnnotationRoutes(app, { authService, annotationService, storage });
  await registerAiRoutes(app, { authService, aiService, annotationService, storage });
  await registerExportRoutes(app, { authService, exportService });

  return app;
}
