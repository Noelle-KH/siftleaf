export {
  ACCENT_MODES,
  DEFAULT_ACCENT,
  DEFAULT_HIGHLIGHT_PALETTE,
  DEFAULT_THEME,
  HIGHLIGHT_COLOR_KEYS,
  THEME_MODES,
  type AccentMode,
  type HighlightColorDefinition,
  type HighlightColorKey,
  type ThemeMode,
} from "./constants/design-tokens.js";

export {
  AccentModeSchema,
  HealthResponseSchema,
  HighlightColorDefinitionSchema,
  HighlightColorKeySchema,
  ThemeModeSchema,
  type HealthResponse,
} from "./schemas/common.js";

export {
  DEFAULT_USER_PREFERENCES,
  FONT_FAMILIES,
  FontFamilySchema,
  HighlightPaletteSchema,
  PlanTierSchema,
  READING_MODES,
  ReadingModeSchema,
  UpdatePreferencesInputSchema,
  UserPreferencesSchema,
  UserSchema,
  type FontFamily,
  type PlanTier,
  type ReadingMode,
  type UpdatePreferencesInput,
  type User,
  type UserPreferences,
} from "./schemas/auth-prefs.js";

export {
  AiUsageStatsSchema,
  BOOK_FORMATS,
  BOOK_STATUSES,
  BookFormatSchema,
  BookSchema,
  BookStatusSchema,
  ReadingStatsSchema,
  RecordReadingSessionInputSchema,
  StatsRangeSchema,
  UpdateBookInputSchema,
  UpdateProgressInputSchema,
  type AiUsageStats,
  type Book,
  type BookFormat,
  type BookStatus,
  type ReadingStats,
  type RecordReadingSessionInput,
  type StatsRange,
  type UpdateBookInput,
  type UpdateProgressInput,
} from "./schemas/books.js";

export { ReadingIdleTimer, type ReadingIdleTimerOptions } from "./reading/idle-timer.js";

export {
  computeWeightedBookProgress,
  denormalizeCropRect,
  estimateReadingMinutes,
  findTextQuoteMatch,
  getVirtualizedPageWindow,
  normalizeCropRect,
  projectHighlightsOntoRuns,
  searchBookChapters,
  type BookChapterContent,
  type ChapterBlock,
  type ChapterSearchHit,
  type HighlightedInlineRun,
  type InlineTextRun,
  type Rect2D,
  type TextHighlightAnchor,
  type TextMatchRange,
  type TextQuoteSelector,
} from "./reading/anchors.js";

export { chunkTextByTokens, estimateTokens } from "./ai/chunking.js";

export {
  AI_PROVIDER_TYPES,
  AiAssistInputSchema,
  AiProviderTypeSchema,
  AiSummarizeInputSchema,
  AiSynthesizeInputSchema,
  AtomicCardDraftSchema,
  MaskedAiConfigSchema,
  UpsertAiConfigInputSchema,
  type AiAssistInput,
  type AiProviderType,
  type AiSummarizeInput,
  type AiSynthesizeInput,
  type AtomicCardDraft,
  type MaskedAiConfig,
  type UpsertAiConfigInput,
} from "./schemas/ai.js";

export {
  buildRelativeImagePath,
  DEFAULT_BOOK_NOTE_TEMPLATE,
  escapeYamlString,
  renderAtomicCardMarkdown,
  renderBookNoteMarkdown,
  slugifyFilename,
  type BookNoteRenderInput,
  type ExportAnnotationItem,
} from "./obsidian/renderer.js";
