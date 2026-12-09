import type { FastifyInstance } from "fastify";
import { AuthError, type AuthService } from "../services/auth.service.js";
import {
  createRequireAuth,
  OAUTH_STATE_COOKIE,
  OAUTH_VERIFIER_COOKIE,
  SESSION_COOKIE_NAME,
} from "./auth-guard.js";

export interface AuthRouteOptions {
  authService: AuthService;
  appOrigin: string;
  isProduction: boolean;
}

export async function registerAuthRoutes(
  app: FastifyInstance,
  options: AuthRouteOptions,
): Promise<void> {
  const { authService, appOrigin, isProduction } = options;
  const requireAuth = createRequireAuth(authService);

  const cookieBase = {
    httpOnly: true,
    sameSite: (isProduction ? "none" : "lax") as "none" | "lax",
    secure: isProduction,
    path: "/",
  };

  app.get("/api/auth/google", async (_request, reply) => {
    const { state, codeVerifier, authUrl } = authService.startOAuth();
    reply.setCookie(OAUTH_STATE_COOKIE, state, { ...cookieBase, maxAge: 600 });
    reply.setCookie(OAUTH_VERIFIER_COOKIE, codeVerifier, { ...cookieBase, maxAge: 600 });
    return reply.redirect(authUrl, 302);
  });

  app.get<{ Querystring: { code?: string; state?: string } }>(
    "/api/auth/google/callback",
    async (request, reply) => {
      const { code = "", state = "" } = request.query;
      const expectedState = request.cookies[OAUTH_STATE_COOKIE] ?? "";
      const codeVerifier = request.cookies[OAUTH_VERIFIER_COOKIE] ?? "";

      reply.clearCookie(OAUTH_STATE_COOKIE, cookieBase);
      reply.clearCookie(OAUTH_VERIFIER_COOKIE, cookieBase);

      try {
        const { sessionToken, expiresAt } = await authService.completeOAuth({
          code,
          state,
          expectedState,
          codeVerifier,
        });

        reply.setCookie(SESSION_COOKIE_NAME, sessionToken, {
          ...cookieBase,
          expires: new Date(expiresAt),
        });
        return reply.redirect(appOrigin, 302);
      } catch (err) {
        if (err instanceof AuthError) {
          return reply.code(400).send({ error: err.code, message: err.message });
        }
        throw err;
      }
    },
  );

  app.get("/api/auth/me", { preHandler: requireAuth }, async (request) => {
    return { user: request.currentUser };
  });

  app.post("/api/auth/logout", async (request, reply) => {
    const token = request.cookies[SESSION_COOKIE_NAME];
    if (token) {
      await authService.logout(token);
    }
    reply.clearCookie(SESSION_COOKIE_NAME, cookieBase);
    return reply.code(204).send();
  });
}
