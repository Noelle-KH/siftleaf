import { afterEach, describe, expect, it } from "vitest";
import { DEFAULT_HIGHLIGHT_PALETTE, DEFAULT_USER_PREFERENCES } from "@siftleaf/shared";
import { createDatabase } from "../db/client.js";
import { initSchema } from "../db/migrate.js";
import { users } from "../db/schema.js";
import { PreferencesService } from "./preferences.service.js";

describe("PreferencesService (multi-tenant isolated)", () => {
  const closers: Array<() => void> = [];

  afterEach(() => {
    while (closers.length > 0) {
      closers.pop()?.();
    }
  });

  async function setup() {
    const conn = createDatabase(":memory:");
    closers.push(conn.close);
    await initSchema(conn.client);

    const now = new Date().toISOString();
    await conn.db.insert(users).values([
      {
        id: "user-a",
        googleSub: "sub-a",
        email: "a@example.com",
        name: "User A",
        avatarUrl: null,
        planTier: "free",
        createdAt: now,
      },
      {
        id: "user-b",
        googleSub: "sub-b",
        email: "b@example.com",
        name: "User B",
        avatarUrl: null,
        planTier: "free",
        createdAt: now,
      },
    ]);

    return { service: new PreferencesService(conn.db) };
  }

  it("returns default preferences when a user has not customized them yet", async () => {
    const { service } = await setup();
    const prefs = await service.getPreferences("user-a");
    expect(prefs).toEqual(DEFAULT_USER_PREFERENCES);
  });

  it("persists partial updates including custom 5-color highlight palette and isolates tenants", async () => {
    const { service } = await setup();

    const customPalette = DEFAULT_HIGHLIGHT_PALETTE.map((item) =>
      item.key === "yellow" ? { ...item, label: "交易策略" } : { ...item },
    );

    const updatedA = await service.updatePreferences("user-a", {
      theme: "sepia",
      accentColor: "amber",
      fontFamily: "serif",
      fontSize: 20,
      lineHeight: 1.9,
      highlightPalette: customPalette,
    });

    expect(updatedA.theme).toBe("sepia");
    expect(updatedA.accentColor).toBe("amber");
    expect(updatedA.highlightPalette[0]?.label).toBe("交易策略");

    // Partial update preserves previous fields
    const patchedA = await service.updatePreferences("user-a", { theme: "dark" });
    expect(patchedA.theme).toBe("dark");
    expect(patchedA.accentColor).toBe("amber");
    expect(patchedA.fontSize).toBe(20);

    // User B stays completely isolated with defaults
    const prefsB = await service.getPreferences("user-b");
    expect(prefsB).toEqual(DEFAULT_USER_PREFERENCES);

    await service.updatePreferences("user-b", { accentColor: "sage" });
    const reloadedA = await service.getPreferences("user-a");
    expect(reloadedA.accentColor).toBe("amber");
    expect(reloadedA.theme).toBe("dark");
  });

  it("persists presetAreas and presetTags with deduplication and tenant isolation", async () => {
    const { service } = await setup();

    const updatedA = await service.updatePreferences("user-a", {
      presetAreas: ["Finance & Trading", "Engineering", "Finance & Trading"],
      presetTags: ["quant", "deep-work", "quant"],
    });

    expect(updatedA.presetAreas).toEqual(["Finance & Trading", "Engineering"]);
    expect(updatedA.presetTags).toEqual(["quant", "deep-work"]);

    // Subsequent unrelated update preserves presetAreas & presetTags
    const patchedA = await service.updatePreferences("user-a", { fontSize: 19 });
    expect(patchedA.presetAreas).toEqual(["Finance & Trading", "Engineering"]);
    expect(patchedA.presetTags).toEqual(["quant", "deep-work"]);

    // User B remains isolated with empty presets
    const prefsB = await service.getPreferences("user-b");
    expect(prefsB.presetAreas).toEqual([]);
    expect(prefsB.presetTags).toEqual([]);
  });
});
