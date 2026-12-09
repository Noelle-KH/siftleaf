import type { FastifyReply, FastifyRequest } from "fastify";
import type { User } from "@siftleaf/shared";
import type { AuthService } from "../services/auth.service.js";

export const SESSION_COOKIE_NAME = "siftleaf_session";
export const OAUTH_STATE_COOKIE = "siftleaf_oauth_state";
export const OAUTH_VERIFIER_COOKIE = "siftleaf_oauth_verifier";

declare module "fastify" {
  interface FastifyRequest {
    currentUser?: User;
  }
}

export function createRequireAuth(authService: AuthService) {
  return async function requireAuth(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const token = request.cookies[SESSION_COOKIE_NAME];
    if (!token) {
      await reply.code(401).send({ error: "UNAUTHORIZED" });
      return;
    }

    const user = await authService.verifySession(token);
    if (!user) {
      await reply.code(401).send({ error: "UNAUTHORIZED" });
      return;
    }

    request.currentUser = user;
  };
}
