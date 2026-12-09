import { describe, expect, it } from "vitest";
import {
  DEFAULT_USER_PREFERENCES,
  FontFamilySchema,
  UpdatePreferencesInputSchema,
  UserPreferencesSchema,
  UserSchema,
} from "./auth-prefs.js";

describe("M1 auth & preferences shared schemas", () => {
  it("validates user profile schema", () => {
    const valid = UserSchema.parse({
      id: "01950000-0000-7000-8000-000000000001",
      email: "reader@siftleaf.app",
      name: "Alice",
      avatarUrl: "https://example.com/a.png",
      planTier: "free",
    });
    expect(valid.planTier).toBe("free");

    expect(() =>
      UserSchema.parse({
        id: "u1",
        email: "not-an-email",
        name: "Alice",
        avatarUrl: null,
        planTier: "free",
      }),
    ).toThrow();
  });

  it("provides valid default user preferences", () => {
    const parsed = UserPreferencesSchema.parse(DEFAULT_USER_PREFERENCES);
    expect(parsed.theme).toBe("light");
    expect(parsed.accentColor).toBe("blue");
    expect(parsed.fontFamily).toBe("sans");
    expect(parsed.fontSize).toBe(18);
    expect(parsed.lineHeight).toBe(1.8);
    expect(parsed.highlightPalette).toHaveLength(5);
  });

  it("enforces font family, fontSize (16-22), and lineHeight (1.6-2.0) bounds", () => {
    expect(FontFamilySchema.parse("serif")).toBe("serif");
    expect(() => FontFamilySchema.parse("comic")).toThrow();

    expect(() => UpdatePreferencesInputSchema.parse({ fontSize: 15 })).toThrow();
    expect(() => UpdatePreferencesInputSchema.parse({ fontSize: 23 })).toThrow();
    expect(() => UpdatePreferencesInputSchema.parse({ lineHeight: 1.5 })).toThrow();
    expect(() => UpdatePreferencesInputSchema.parse({ lineHeight: 2.1 })).toThrow();

    const validPatch = UpdatePreferencesInputSchema.parse({
      theme: "sepia",
      accentColor: "sage",
      fontSize: 20,
      lineHeight: 1.9,
    });
    expect(validPatch.theme).toBe("sepia");
  });

  it("rejects duplicate highlight keys or duplicate orders in palette update", () => {
    const duplicateKeys = [
      { key: "yellow", label: "A", order: 0 },
      { key: "yellow", label: "B", order: 1 },
      { key: "green", label: "C", order: 2 },
      { key: "purple", label: "D", order: 3 },
      { key: "coral", label: "E", order: 4 },
    ];
    expect(() => UpdatePreferencesInputSchema.parse({ highlightPalette: duplicateKeys })).toThrow();

    const duplicateOrders = [
      { key: "yellow", label: "A", order: 0 },
      { key: "blue", label: "B", order: 0 },
      { key: "green", label: "C", order: 2 },
      { key: "purple", label: "D", order: 3 },
      { key: "coral", label: "E", order: 4 },
    ];
    expect(() =>
      UpdatePreferencesInputSchema.parse({ highlightPalette: duplicateOrders }),
    ).toThrow();
  });
});
