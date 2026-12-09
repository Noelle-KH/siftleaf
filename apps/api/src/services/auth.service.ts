import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import type { User } from "@siftleaf/shared";
import type { AppDatabase } from "../db/client.js";
import { sessions, users } from "../db/schema.js";
import { SystemClock, type ClockPort, type OAuthVerifierPort } from "../domain/ports.js";
import { computePkceChallenge, generateRandomToken, sha256Hex } from "../domain/security.js";

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

export class AuthError extends Error {
  constructor(
    public readonly code: "INVALID_OAUTH_STATE" | "OAUTH_EXCHANGE_FAILED",
    message: string,
  ) {
    super(message);
    this.name = "AuthError";
  }
}

export class AuthService {
  constructor(
    private readonly db: AppDatabase,
    private readonly oauth: OAuthVerifierPort,
    private readonly clock: ClockPort = SystemClock,
  ) {}

  startOAuth(): { state: string; codeVerifier: string; authUrl: string } {
    const state = generateRandomToken(24);
    const codeVerifier = generateRandomToken(32);
    const codeChallenge = computePkceChallenge(codeVerifier);
    const authUrl = this.oauth.buildAuthorizationUrl({ state, codeChallenge });
    return { state, codeVerifier, authUrl };
  }

  async completeOAuth(params: {
    code: string;
    state: string;
    expectedState: string;
    codeVerifier: string;
  }): Promise<{ user: User; sessionToken: string; expiresAt: number }> {
    if (!params.state || params.state !== params.expectedState) {
      throw new AuthError("INVALID_OAUTH_STATE", "OAuth state mismatch");
    }

    let profile;
    try {
      profile = await this.oauth.exchangeCode({
        code: params.code,
        codeVerifier: params.codeVerifier,
      });
    } catch {
      throw new AuthError("OAUTH_EXCHANGE_FAILED", "Failed to exchange OAuth code");
    }

    const nowMs = this.clock.now();
    const nowIso = new Date(nowMs).toISOString();

    const existing = await this.db
      .select()
      .from(users)
      .where(eq(users.googleSub, profile.googleSub))
      .limit(1);

    let user: User;
    if (existing[0]) {
      await this.db
        .update(users)
        .set({
          email: profile.email,
          name: profile.name,
          avatarUrl: profile.avatarUrl,
        })
        .where(eq(users.id, existing[0].id));

      user = {
        id: existing[0].id,
        email: profile.email,
        name: profile.name,
        avatarUrl: profile.avatarUrl,
        planTier: existing[0].planTier,
      };
    } else {
      const id = randomUUID();
      await this.db.insert(users).values({
        id,
        googleSub: profile.googleSub,
        email: profile.email,
        name: profile.name,
        avatarUrl: profile.avatarUrl,
        planTier: "free",
        createdAt: nowIso,
      });
      user = {
        id,
        email: profile.email,
        name: profile.name,
        avatarUrl: profile.avatarUrl,
        planTier: "free",
      };
    }

    const sessionToken = generateRandomToken(32);
    const sessionHash = sha256Hex(sessionToken);
    const expiresAt = nowMs + SESSION_TTL_MS;

    await this.db.insert(sessions).values({
      id: sessionHash,
      userId: user.id,
      expiresAt,
      createdAt: nowIso,
    });

    return { user, sessionToken, expiresAt };
  }

  async verifySession(sessionToken: string): Promise<User | null> {
    if (!sessionToken) return null;
    const sessionHash = sha256Hex(sessionToken);

    const rows = await this.db
      .select({
        expiresAt: sessions.expiresAt,
        user: users,
      })
      .from(sessions)
      .innerJoin(users, eq(sessions.userId, users.id))
      .where(eq(sessions.id, sessionHash))
      .limit(1);

    const row = rows[0];
    if (!row) return null;

    if (row.expiresAt <= this.clock.now()) {
      await this.db.delete(sessions).where(eq(sessions.id, sessionHash));
      return null;
    }

    return {
      id: row.user.id,
      email: row.user.email,
      name: row.user.name,
      avatarUrl: row.user.avatarUrl,
      planTier: row.user.planTier,
    };
  }

  async logout(sessionToken: string): Promise<void> {
    if (!sessionToken) return;
    const sessionHash = sha256Hex(sessionToken);
    await this.db.delete(sessions).where(eq(sessions.id, sessionHash));
  }
}
