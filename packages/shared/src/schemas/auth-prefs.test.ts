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
    expect(parsed.theme).toBe("system");
    expect(parsed.accentColor).toBe("sage");
    expect(parsed.fontFamily).toBe("sans");
    expect(parsed.fontSize).toBe(18);
    expect(parsed.lineHeight).toBe(1.8);
    expect(parsed.highlightPalette).toHaveLength(5);
  });

  it("enforces font family, fontSize (14-28), and lineHeight (1.4-2.2) bounds", () => {
    expect(FontFamilySchema.parse("serif")).toBe("serif");
    expect(() => FontFamilySchema.parse("comic")).toThrow();

    expect(() => UpdatePreferencesInputSchema.parse({ fontSize: 13 })).toThrow();
    expect(() => UpdatePreferencesInputSchema.parse({ fontSize: 29 })).toThrow();
    expect(UpdatePreferencesInputSchema.parse({ fontSize: 14 }).fontSize).toBe(14);
    expect(UpdatePreferencesInputSchema.parse({ fontSize: 28 }).fontSize).toBe(28);
    expect(() => UpdatePreferencesInputSchema.parse({ lineHeight: 1.3 })).toThrow();
    expect(() => UpdatePreferencesInputSchema.parse({ lineHeight: 2.3 })).toThrow();
    expect(UpdatePreferencesInputSchema.parse({ lineHeight: 1.4 }).lineHeight).toBe(1.4);
    expect(UpdatePreferencesInputSchema.parse({ lineHeight: 2.2 }).lineHeight).toBe(2.2);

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
