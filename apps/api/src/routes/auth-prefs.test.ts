import { afterEach, describe, expect, it } from "vitest";
import { DEFAULT_HIGHLIGHT_PALETTE, DEFAULT_USER_PREFERENCES } from "@siftleaf/shared";
import { buildApp } from "../app.js";
import { createDatabase } from "../db/client.js";
import { initSchema } from "../db/migrate.js";
import { FakeOAuthVerifier } from "../infra/fake-oauth.js";

function extractCookieHeader(setCookies: string | string[] | undefined): string {
  const list = Array.isArray(setCookies) ? setCookies : setCookies ? [setCookies] : [];
  return list
    .map((c) => c.split(";")[0]?.trim())
    .filter(Boolean)
    .join("; ");
}

describe("Auth & Preferences HTTP API (with multi-tenant IDOR protection)", () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()?.();
    }
  });

  async function createTestApp() {
    const conn = createDatabase(":memory:");
    await initSchema(conn.client);
    const oauth = new FakeOAuthVerifier();
    const app = await buildApp({ db: conn.db, oauth });
    cleanups.push(async () => {
      await app.close();
      conn.close();
    });
    return { app, oauth };
  }

  async function loginAs(
    app: Awaited<ReturnType<typeof createTestApp>>["app"],
    oauth: FakeOAuthVerifier,
    code: string,
    profile: { googleSub: string; email: string; name: string; avatarUrl: string | null },
  ) {
    oauth.registerCode(code, profile);

    const startRes = await app.inject({ method: "GET", url: "/api/auth/google" });
    expect(startRes.statusCode).toBe(302);
    const location = startRes.headers.location ?? "";
    const state = new URL(location).searchParams.get("state") ?? "";
    const oauthCookies = extractCookieHeader(startRes.headers["set-cookie"]);

    const cbRes = await app.inject({
      method: "GET",
      url: `/api/auth/google/callback?code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}`,
      headers: { cookie: oauthCookies },
    });
    expect(cbRes.statusCode).toBe(302);
    const setCookieHeader = cbRes.headers["set-cookie"];
    const sessionCookies = extractCookieHeader(setCookieHeader);
    expect(sessionCookies).toContain("siftleaf_session=");
    return { cookie: sessionCookies, rawSetCookie: setCookieHeader };
  }

  it("rejects unauthenticated requests to protected endpoints with 401", async () => {
    const { app } = await createTestApp();

    const meRes = await app.inject({ method: "GET", url: "/api/auth/me" });
    expect(meRes.statusCode).toBe(401);

    const getPrefsRes = await app.inject({ method: "GET", url: "/api/preferences" });
    expect(getPrefsRes.statusCode).toBe(401);

    const patchPrefsRes = await app.inject({
      method: "PATCH",
      url: "/api/preferences",
      payload: { theme: "dark" },
    });
    expect(patchPrefsRes.statusCode).toBe(401);
  });

  it("rejects Google OAuth callback when PKCE state does not match", async () => {
    const { app, oauth } = await createTestApp();
    oauth.registerCode("valid-code", {
      googleSub: "sub-1",
      email: "user@example.com",
      name: "User",
      avatarUrl: null,
    });

    const startRes = await app.inject({ method: "GET", url: "/api/auth/google" });
    const oauthCookies = extractCookieHeader(startRes.headers["set-cookie"]);

    const badCb = await app.inject({
      method: "GET",
      url: "/api/auth/google/callback?code=valid-code&state=forged-state",
      headers: { cookie: oauthCookies },
    });
    expect(badCb.statusCode).toBe(400);
    expect(badCb.json()).toMatchObject({ error: "INVALID_OAUTH_STATE" });
  });

  it("completes login, returns /api/auth/me, and revokes session on logout", async () => {
    const { app, oauth } = await createTestApp();
    const { cookie, rawSetCookie } = await loginAs(app, oauth, "code-a", {
      googleSub: "sub-a",
      email: "alice@example.com",
      name: "Alice",
      avatarUrl: "https://example.com/a.png",
    });

    const joined = Array.isArray(rawSetCookie) ? rawSetCookie.join(" ") : (rawSetCookie ?? "");
    expect(joined).toContain("HttpOnly");
    expect(joined).toContain("SameSite=Lax");

    const meRes = await app.inject({
      method: "GET",
      url: "/api/auth/me",
      headers: { cookie },
    });
    expect(meRes.statusCode).toBe(200);
    expect(meRes.json()).toMatchObject({
      user: { email: "alice@example.com", name: "Alice", planTier: "free" },
    });

    const logoutRes = await app.inject({
      method: "POST",
      url: "/api/auth/logout",
      headers: { cookie },
    });
    expect(logoutRes.statusCode).toBe(204);

    const afterLogoutRes = await app.inject({
      method: "GET",
      url: "/api/auth/me",
      headers: { cookie },
    });
    expect(afterLogoutRes.statusCode).toBe(401);
  });

  it("isolates preferences per tenant and rejects unknown/IDOR fields", async () => {
    const { app, oauth } = await createTestApp();
    const userA = await loginAs(app, oauth, "code-a", {
      googleSub: "sub-a",
      email: "a@example.com",
      name: "User A",
      avatarUrl: null,
    });
    const userB = await loginAs(app, oauth, "code-b", {
      googleSub: "sub-b",
      email: "b@example.com",
      name: "User B",
      avatarUrl: null,
    });

    const customPalette = DEFAULT_HIGHLIGHT_PALETTE.map((item) =>
      item.key === "blue" ? { ...item, label: "實作待辦" } : { ...item },
    );

    const updateARes = await app.inject({
      method: "PATCH",
      url: "/api/preferences",
      headers: { cookie: userA.cookie },
      payload: {
        theme: "sepia",
        accentColor: "sage",
        highlightPalette: customPalette,
      },
    });
    expect(updateARes.statusCode).toBe(200);
    expect(updateARes.json()).toMatchObject({
      theme: "sepia",
      accentColor: "sage",
    });

    // User B cannot see User A's preferences
    const getBRes = await app.inject({
      method: "GET",
      url: "/api/preferences",
      headers: { cookie: userB.cookie },
    });
    expect(getBRes.statusCode).toBe(200);
    expect(getBRes.json()).toEqual(DEFAULT_USER_PREFERENCES);

    // User B trying to inject userId in payload is rejected with 400
    const meA = await app.inject({
      method: "GET",
      url: "/api/auth/me",
      headers: { cookie: userA.cookie },
    });
    const userAId = (meA.json() as { user: { id: string } }).user.id;

    const idorAttempt = await app.inject({
      method: "PATCH",
      url: "/api/preferences",
      headers: { cookie: userB.cookie },
      payload: { userId: userAId, theme: "dark" },
    });
    expect(idorAttempt.statusCode).toBe(400);

    // User A's preferences remain untouched
    const getARes = await app.inject({
      method: "GET",
      url: "/api/preferences",
      headers: { cookie: userA.cookie },
    });
    expect(getARes.statusCode).toBe(200);
    expect(getARes.json()).toMatchObject({
      theme: "sepia",
      accentColor: "sage",
    });
    expect(
      (getARes.json() as typeof DEFAULT_USER_PREFERENCES).highlightPalette.find(
        (c) => c.key === "blue",
      )?.label,
    ).toBe("實作待辦");
  });
});
