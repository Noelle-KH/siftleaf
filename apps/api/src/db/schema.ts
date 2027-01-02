import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  googleSub: text("google_sub").notNull().unique(),
  email: text("email").notNull(),
  name: text("name").notNull(),
  avatarUrl: text("avatar_url"),
  planTier: text("plan_tier", { enum: ["free", "pro"] })
    .notNull()
    .default("free"),
  createdAt: text("created_at").notNull(),
});

export const sessions = sqliteTable("sessions", {
  id: text("id").primaryKey(), // SHA-256 hex of raw session token
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expiresAt: integer("expires_at").notNull(), // Unix epoch ms
  createdAt: text("created_at").notNull(),
});

export const userPreferences = sqliteTable("user_preferences", {
  userId: text("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  theme: text("theme", { enum: ["system", "light", "dark", "sepia"] })
    .notNull()
    .default("system"),
  accentColor: text("accent_color", { enum: ["blue", "amber", "sage", "mono"] })
    .notNull()
    .default("sage"),
  fontFamily: text("font_family", { enum: ["sans", "serif"] })
    .notNull()
    .default("sans"),
  readingMode: text("reading_mode", { enum: ["paginated", "scrolled"] })
    .notNull()
    .default("paginated"),
  fontSize: integer("font_size").notNull().default(18),
  lineHeight: real("line_height").notNull().default(1.8),
  highlightPaletteJson: text("highlight_palette_json").notNull(),
  presetAreasJson: text("preset_areas_json").notNull().default("[]"),
  presetTagsJson: text("preset_tags_json").notNull().default("[]"),
  updatedAt: text("updated_at").notNull(),
});

export const books = sqliteTable("books", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  author: text("author").notNull().default(""),
  format: text("format", { enum: ["epub", "pdf"] }).notNull(),
  status: text("status", { enum: ["inbox", "later", "archive"] })
    .notNull()
    .default("inbox"),
  isStarred: integer("is_starred").notNull().default(0),
  area: text("area"),
  storageKey: text("storage_key").notNull(),
  coverKey: text("cover_key"),
  fileSizeBytes: integer("file_size_bytes").notNull(),
  totalPages: integer("total_pages"),
  progressPercent: real("progress_percent").notNull().default(0),
  lastLocation: text("last_location"),
  summaryMarkdown: text("summary_markdown"),
  lastReadAt: text("last_read_at"),
  createdAt: text("created_at").notNull(),
});

export const tags = sqliteTable("tags", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
});

export const bookTags = sqliteTable("book_tags", {
  bookId: text("book_id")
    .notNull()
    .references(() => books.id, { onDelete: "cascade" }),
  tagId: text("tag_id")
    .notNull()
    .references(() => tags.id, { onDelete: "cascade" }),
});

export const readingSessions = sqliteTable("reading_sessions", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  bookId: text("book_id")
    .notNull()
    .references(() => books.id, { onDelete: "cascade" }),
  startedAt: integer("started_at").notNull(),
  endedAt: integer("ended_at").notNull(),
  durationSeconds: integer("duration_seconds").notNull(),
});

export const annotations = sqliteTable("annotations", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  bookId: text("book_id")
    .notNull()
    .references(() => books.id, { onDelete: "cascade" }),
  type: text("type", { enum: ["highlight", "pdf_crop"] }).notNull(),
  colorKey: text("color_key", {
    enum: ["yellow", "blue", "green", "purple", "coral"],
  }).notNull(),
  chapterTitle: text("chapter_title"),
  location: text("location").notNull(),
  textQuote: text("text_quote"),
  textPrefix: text("text_prefix"),
  textSuffix: text("text_suffix"),
  cropRectJson: text("crop_rect_json"),
  imageStorageKey: text("image_storage_key"),
  noteMarkdown: text("note_markdown"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const userAiConfigs = sqliteTable("user_ai_configs", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: "cascade" }),
  provider: text("provider", {
    enum: ["openai", "gemini", "claude", "openai_compatible"],
  }).notNull(),
  baseUrl: text("base_url"),
  model: text("model").notNull(),
  encryptedApiKey: text("encrypted_api_key").notNull(),
  iv: text("iv").notNull(),
  authTag: text("auth_tag").notNull(),
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
  createdAt: text("created_at").notNull(),
});

export const aiUsageLedger = sqliteTable("ai_usage_ledger", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  billingSource: text("billing_source", { enum: ["byok", "platform_quota"] }).notNull(),
  provider: text("provider").notNull(),
  model: text("model").notNull(),
  feature: text("feature").notNull(),
  promptTokens: integer("prompt_tokens").notNull(),
  completionTokens: integer("completion_tokens").notNull(),
  createdAt: text("created_at").notNull(),
});

export const exportTemplates = sqliteTable("export_templates", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  mode: text("mode", { enum: ["book_note", "atomic_card"] }).notNull(),
  templateBody: text("template_body").notNull(),
  groupBy: text("group_by", { enum: ["chapter", "color"] })
    .notNull()
    .default("chapter"),
  imagePathPrefix: text("image_path_prefix").notNull().default("assets/{{book_slug}}/"),
  isDefault: integer("is_default", { mode: "boolean" }).notNull().default(false),
  createdAt: text("created_at").notNull(),
});
