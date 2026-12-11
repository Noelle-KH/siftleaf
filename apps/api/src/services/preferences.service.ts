import { eq } from "drizzle-orm";
import {
  DEFAULT_USER_PREFERENCES,
  HighlightPaletteSchema,
  UpdatePreferencesInputSchema,
  type UpdatePreferencesInput,
  type UserPreferences,
} from "@siftleaf/shared";
import type { AppDatabase } from "../db/client.js";
import { userPreferences } from "../db/schema.js";

function normalizeStringList(items: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of items) {
    const cleaned = raw.trim();
    if (cleaned && !seen.has(cleaned)) {
      seen.add(cleaned);
      out.push(cleaned);
    }
  }
  return out;
}

function parseJsonStringArray(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return normalizeStringList(parsed.filter((v): v is string => typeof v === "string"));
  } catch {
    return [];
  }
}

export class PreferencesService {
  constructor(private readonly db: AppDatabase) {}

  async getPreferences(userId: string): Promise<UserPreferences> {
    const rows = await this.db
      .select()
      .from(userPreferences)
      .where(eq(userPreferences.userId, userId))
      .limit(1);

    const row = rows[0];
    if (!row) {
      return {
        ...DEFAULT_USER_PREFERENCES,
        highlightPalette: DEFAULT_USER_PREFERENCES.highlightPalette.map((item) => ({ ...item })),
        presetAreas: [],
        presetTags: [],
      };
    }

    const parsedPalette = HighlightPaletteSchema.parse(JSON.parse(row.highlightPaletteJson));
    return {
      theme: row.theme,
      accentColor: row.accentColor,
      fontFamily: row.fontFamily,
      readingMode: row.readingMode,
      fontSize: row.fontSize,
      lineHeight: row.lineHeight,
      highlightPalette: parsedPalette,
      presetAreas: parseJsonStringArray(row.presetAreasJson),
      presetTags: parseJsonStringArray(row.presetTagsJson),
    };
  }

  async updatePreferences(userId: string, input: UpdatePreferencesInput): Promise<UserPreferences> {
    const validated = UpdatePreferencesInputSchema.parse(input);
    const current = await this.getPreferences(userId);

    const next: UserPreferences = {
      theme: validated.theme ?? current.theme,
      accentColor: validated.accentColor ?? current.accentColor,
      fontFamily: validated.fontFamily ?? current.fontFamily,
      readingMode: validated.readingMode ?? current.readingMode,
      fontSize: validated.fontSize ?? current.fontSize,
      lineHeight: validated.lineHeight ?? current.lineHeight,
      highlightPalette: validated.highlightPalette ?? current.highlightPalette,
      presetAreas:
        validated.presetAreas !== undefined
          ? normalizeStringList(validated.presetAreas)
          : current.presetAreas,
      presetTags:
        validated.presetTags !== undefined
          ? normalizeStringList(validated.presetTags)
          : current.presetTags,
    };

    const nowIso = new Date().toISOString();
    const existing = await this.db
      .select({ userId: userPreferences.userId })
      .from(userPreferences)
      .where(eq(userPreferences.userId, userId))
      .limit(1);

    if (existing[0]) {
      await this.db
        .update(userPreferences)
        .set({
          theme: next.theme,
          accentColor: next.accentColor,
          fontFamily: next.fontFamily,
          readingMode: next.readingMode,
          fontSize: next.fontSize,
          lineHeight: next.lineHeight,
          highlightPaletteJson: JSON.stringify(next.highlightPalette),
          presetAreasJson: JSON.stringify(next.presetAreas),
          presetTagsJson: JSON.stringify(next.presetTags),
          updatedAt: nowIso,
        })
        .where(eq(userPreferences.userId, userId));
    } else {
      await this.db.insert(userPreferences).values({
        userId,
        theme: next.theme,
        accentColor: next.accentColor,
        fontFamily: next.fontFamily,
        readingMode: next.readingMode,
        fontSize: next.fontSize,
        lineHeight: next.lineHeight,
        highlightPaletteJson: JSON.stringify(next.highlightPalette),
        presetAreasJson: JSON.stringify(next.presetAreas),
        presetTagsJson: JSON.stringify(next.presetTags),
        updatedAt: nowIso,
      });
    }

    return next;
  }
}
