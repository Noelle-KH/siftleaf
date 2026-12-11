import { z } from "zod";
import {
  DEFAULT_ACCENT,
  DEFAULT_HIGHLIGHT_PALETTE,
  DEFAULT_THEME,
} from "../constants/design-tokens.js";
import { AccentModeSchema, HighlightColorDefinitionSchema, ThemeModeSchema } from "./common.js";

export const PlanTierSchema = z.enum(["free", "pro"]);
export type PlanTier = z.infer<typeof PlanTierSchema>;

export const UserSchema = z.object({
  id: z.string().min(1),
  email: z.string().email(),
  name: z.string().min(1),
  avatarUrl: z.string().url().nullable(),
  planTier: PlanTierSchema,
});
export type User = z.infer<typeof UserSchema>;

export const FONT_FAMILIES = ["sans", "serif"] as const;
export const FontFamilySchema = z.enum(FONT_FAMILIES);
export type FontFamily = z.infer<typeof FontFamilySchema>;

export const READING_MODES = ["paginated", "scrolled"] as const;
export const ReadingModeSchema = z.enum(READING_MODES);
export type ReadingMode = z.infer<typeof ReadingModeSchema>;

export const HighlightPaletteSchema = z
  .array(HighlightColorDefinitionSchema)
  .length(5)
  .refine((items) => new Set(items.map((item) => item.key)).size === items.length, {
    message: "Highlight palette keys must be unique",
  })
  .refine((items) => new Set(items.map((item) => item.order)).size === items.length, {
    message: "Highlight palette orders must be unique",
  });

export const UserPreferencesSchema = z.object({
  theme: ThemeModeSchema,
  accentColor: AccentModeSchema,
  fontFamily: FontFamilySchema,
  readingMode: ReadingModeSchema,
  fontSize: z.number().int().min(16).max(22),
  lineHeight: z.number().min(1.6).max(2.0),
  highlightPalette: HighlightPaletteSchema,
  presetAreas: z.array(z.string().trim().min(1).max(80)).max(50).default([]),
  presetTags: z.array(z.string().trim().min(1).max(60)).max(100).default([]),
});
export type UserPreferences = z.infer<typeof UserPreferencesSchema>;

export const UpdatePreferencesInputSchema = UserPreferencesSchema.partial().strict();
export type UpdatePreferencesInput = z.infer<typeof UpdatePreferencesInputSchema>;

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  theme: DEFAULT_THEME,
  accentColor: DEFAULT_ACCENT,
  fontFamily: "sans",
  readingMode: "paginated",
  fontSize: 18,
  lineHeight: 1.8,
  highlightPalette: DEFAULT_HIGHLIGHT_PALETTE.map((item) => ({ ...item })),
  presetAreas: [],
  presetTags: [],
};
