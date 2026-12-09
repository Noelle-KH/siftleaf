import { z } from "zod";
import { ACCENT_MODES, HIGHLIGHT_COLOR_KEYS, THEME_MODES } from "../constants/design-tokens.js";

export const ThemeModeSchema = z.enum(THEME_MODES);
export const AccentModeSchema = z.enum(ACCENT_MODES);
export const HighlightColorKeySchema = z.enum(HIGHLIGHT_COLOR_KEYS);

export const HighlightColorDefinitionSchema = z.object({
  key: HighlightColorKeySchema,
  label: z.string().trim().min(1).max(40),
  order: z.number().int().min(0).max(4),
});

export const HealthResponseSchema = z.object({
  status: z.literal("ok"),
});

export type HealthResponse = z.infer<typeof HealthResponseSchema>;
