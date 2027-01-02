import { describe, expect, it } from "vitest";
import {
  ACCENT_MODES,
  DEFAULT_ACCENT,
  DEFAULT_HIGHLIGHT_PALETTE,
  DEFAULT_THEME,
  THEME_MODES,
} from "./design-tokens.js";
import {
  AccentModeSchema,
  HealthResponseSchema,
  HighlightColorKeySchema,
  ThemeModeSchema,
} from "../schemas/common.js";

describe("design-tokens constants", () => {
  it("defines the 4 theme modes with system as default", () => {
    expect(THEME_MODES).toEqual(["system", "light", "dark", "sepia"]);
    expect(DEFAULT_THEME).toBe("system");
  });

  it("defines the 4 accent color modes with sage as default", () => {
    expect(ACCENT_MODES).toEqual(["blue", "amber", "sage", "mono"]);
    expect(DEFAULT_ACCENT).toBe("sage");
  });

  it("defines the 5 default semantic highlight colors in order", () => {
    expect(DEFAULT_HIGHLIGHT_PALETTE).toHaveLength(5);
    expect(DEFAULT_HIGHLIGHT_PALETTE.map((item) => item.key)).toEqual([
      "yellow",
      "blue",
      "green",
      "purple",
      "coral",
    ]);
    expect(DEFAULT_HIGHLIGHT_PALETTE.map((item) => item.label)).toEqual([
      "核心觀點",
      "行動清單",
      "金句／案例",
      "疑問／反思",
      "重要警訊",
    ]);
    expect(DEFAULT_HIGHLIGHT_PALETTE.map((item) => item.order)).toEqual([0, 1, 2, 3, 4]);
  });
});

describe("common Zod schemas", () => {
  it("validates theme, accent, and highlight keys strictly", () => {
    expect(ThemeModeSchema.parse("sepia")).toBe("sepia");
    expect(() => ThemeModeSchema.parse("midnight")).toThrow();

    expect(AccentModeSchema.parse("sage")).toBe("sage");
    expect(() => AccentModeSchema.parse("pink")).toThrow();

    expect(HighlightColorKeySchema.parse("coral")).toBe("coral");
    expect(() => HighlightColorKeySchema.parse("orange")).toThrow();
  });

  it("validates health response contract", () => {
    expect(HealthResponseSchema.parse({ status: "ok" })).toEqual({ status: "ok" });
    expect(() => HealthResponseSchema.parse({ status: "down" })).toThrow();
  });
});
