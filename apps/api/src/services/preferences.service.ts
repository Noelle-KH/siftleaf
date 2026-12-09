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
        updatedAt: nowIso,
      });
    }

    return next;
  }
}
