import type { FastifyInstance } from "fastify";
import type { HealthResponse } from "@siftleaf/shared";

export async function registerHealthRoutes(app: FastifyInstance): Promise<void> {
  app.get("/api/health", async (): Promise<HealthResponse> => {
    return { status: "ok" };
  });
}
