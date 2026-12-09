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
  theme: text("theme", { enum: ["light", "dark", "sepia"] })
    .notNull()
    .default("light"),
  accentColor: text("accent_color", { enum: ["blue", "amber", "sage", "mono"] })
    .notNull()
    .default("blue"),
  fontFamily: text("font_family", { enum: ["sans", "serif"] })
    .notNull()
    .default("sans"),
  fontSize: integer("font_size").notNull().default(18),
  lineHeight: real("line_height").notNull().default(1.8),
  highlightPaletteJson: text("highlight_palette_json").notNull(),
  updatedAt: text("updated_at").notNull(),
});
