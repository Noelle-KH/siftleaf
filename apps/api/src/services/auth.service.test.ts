import { afterEach, describe, expect, it } from "vitest";
import { createDatabase } from "../db/client.js";
import { initSchema } from "../db/migrate.js";
import { FakeOAuthVerifier } from "../infra/fake-oauth.js";
import { AuthService, AuthError } from "./auth.service.js";

describe("AuthService", () => {
  const closers: Array<() => void> = [];

  afterEach(() => {
    while (closers.length > 0) {
      closers.pop()?.();
    }
  });

  async function setup(initialNow = 1_700_000_000_000) {
    const conn = createDatabase(":memory:");
    closers.push(conn.close);
    await initSchema(conn.client);

    let nowMs = initialNow;
    const oauth = new FakeOAuthVerifier();
    const service = new AuthService(conn.db, oauth, { now: () => nowMs });
    return {
      service,
      oauth,
      advanceMs: (delta: number) => {
        nowMs += delta;
      },
    };
  }

  it("generates OAuth start params with PKCE challenge and rejects mismatched state", async () => {
    const { service } = await setup();
    const started = service.startOAuth();

    expect(started.state.length).toBeGreaterThanOrEqual(24);
    expect(started.codeVerifier.length).toBeGreaterThanOrEqual(32);
    expect(started.authUrl).toContain(started.state);
    expect(started.authUrl).toContain("code_challenge=");

    await expect(
      service.completeOAuth({
        code: "valid-code",
        state: "tampered-state",
        expectedState: started.state,
        codeVerifier: started.codeVerifier,
      }),
    ).rejects.toThrow(AuthError);
  });

  it("creates user + session on first login, reuses user on second login, and enforces expiration + logout", async () => {
    const { service, oauth, advanceMs } = await setup();
    oauth.registerCode("code-alice-1", {
      googleSub: "sub-alice",
      email: "alice@example.com",
      name: "Alice",
      avatarUrl: "https://example.com/alice.png",
    });

    const started = service.startOAuth();
    const first = await service.completeOAuth({
      code: "code-alice-1",
      state: started.state,
      expectedState: started.state,
      codeVerifier: started.codeVerifier,
    });

    expect(first.user.email).toBe("alice@example.com");
    expect(first.user.planTier).toBe("free");

    const verified = await service.verifySession(first.sessionToken);
    expect(verified?.id).toBe(first.user.id);
    expect(await service.verifySession("unknown-token")).toBeNull();

    // Second login with same googleSub reuses the same user id and updates name
    oauth.registerCode("code-alice-2", {
      googleSub: "sub-alice",
      email: "alice@example.com",
      name: "Alice Updated",
      avatarUrl: null,
    });
    const second = await service.completeOAuth({
      code: "code-alice-2",
      state: started.state,
      expectedState: started.state,
      codeVerifier: started.codeVerifier,
    });
    expect(second.user.id).toBe(first.user.id);
    expect(second.user.name).toBe("Alice Updated");

    // Logout revokes first session only
    await service.logout(first.sessionToken);
    expect(await service.verifySession(first.sessionToken)).toBeNull();
    expect((await service.verifySession(second.sessionToken))?.id).toBe(first.user.id);

    // Advance past 30-day session TTL -> expired
    advanceMs(31 * 24 * 60 * 60 * 1000);
    expect(await service.verifySession(second.sessionToken)).toBeNull();
  });
});
