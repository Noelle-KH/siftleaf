import type { Client } from "@libsql/client";

const SCHEMA_STATEMENTS = [
  `PRAGMA foreign_keys = ON`,
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    google_sub TEXT NOT NULL UNIQUE,
    email TEXT NOT NULL,
    name TEXT NOT NULL,
    avatar_url TEXT,
    plan_tier TEXT NOT NULL DEFAULT 'free',
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id)`,
  `CREATE TABLE IF NOT EXISTS user_preferences (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    theme TEXT NOT NULL DEFAULT 'system',
    accent_color TEXT NOT NULL DEFAULT 'sage',
    font_family TEXT NOT NULL DEFAULT 'sans',
    reading_mode TEXT NOT NULL DEFAULT 'paginated',
    font_size INTEGER NOT NULL DEFAULT 18,
    line_height REAL NOT NULL DEFAULT 1.8,
    highlight_palette_json TEXT NOT NULL,
    preset_areas_json TEXT NOT NULL DEFAULT '[]',
    preset_tags_json TEXT NOT NULL DEFAULT '[]',
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS books (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    author TEXT NOT NULL DEFAULT '',
    format TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'inbox',
    is_starred INTEGER NOT NULL DEFAULT 0,
    area TEXT,
    storage_key TEXT NOT NULL,
    cover_key TEXT,
    file_size_bytes INTEGER NOT NULL,
    total_pages INTEGER,
    progress_percent REAL NOT NULL DEFAULT 0,
    last_location TEXT,
    summary_markdown TEXT,
    last_read_at TEXT,
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_books_user_status ON books(user_id, status, last_read_at DESC)`,
  `CREATE TABLE IF NOT EXISTS tags (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    UNIQUE(user_id, name)
  )`,
  `CREATE TABLE IF NOT EXISTS book_tags (
    book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
    tag_id TEXT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
    PRIMARY KEY (book_id, tag_id)
  )`,
  `CREATE TABLE IF NOT EXISTS reading_sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
    started_at INTEGER NOT NULL,
    ended_at INTEGER NOT NULL,
    duration_seconds INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_reading_sessions_user_started ON reading_sessions(user_id, started_at)`,
  `CREATE TABLE IF NOT EXISTS annotations (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
    type TEXT NOT NULL,
    color_key TEXT NOT NULL,
    chapter_title TEXT,
    location TEXT NOT NULL,
    text_quote TEXT,
    text_prefix TEXT,
    text_suffix TEXT,
    crop_rect_json TEXT,
    image_storage_key TEXT,
    note_markdown TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_annotations_user_book ON annotations(user_id, book_id, created_at)`,
  `CREATE TABLE IF NOT EXISTS user_ai_configs (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    provider TEXT NOT NULL,
    base_url TEXT,
    model TEXT NOT NULL,
    encrypted_api_key TEXT NOT NULL,
    iv TEXT NOT NULL,
    auth_tag TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS ai_usage_ledger (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    billing_source TEXT NOT NULL,
    provider TEXT NOT NULL,
    model TEXT NOT NULL,
    feature TEXT NOT NULL,
    prompt_tokens INTEGER NOT NULL,
    completion_tokens INTEGER NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_ai_usage_user_created ON ai_usage_ledger(user_id, created_at)`,
  `CREATE TABLE IF NOT EXISTS export_templates (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    mode TEXT NOT NULL,
    template_body TEXT NOT NULL,
    group_by TEXT NOT NULL DEFAULT 'chapter',
    image_path_prefix TEXT NOT NULL DEFAULT 'assets/{{book_slug}}/',
    is_default INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_export_templates_user ON export_templates(user_id)`,
];

export async function initSchema(client: Client): Promise<void> {
  for (const sql of SCHEMA_STATEMENTS) {
    await client.execute(sql);
  }
  // Safe additive migrations for existing local databases
  const additiveColumns = [
    `ALTER TABLE user_preferences ADD COLUMN reading_mode TEXT NOT NULL DEFAULT 'paginated'`,
    `ALTER TABLE user_preferences ADD COLUMN preset_areas_json TEXT NOT NULL DEFAULT '[]'`,
    `ALTER TABLE user_preferences ADD COLUMN preset_tags_json TEXT NOT NULL DEFAULT '[]'`,
    `ALTER TABLE books ADD COLUMN is_starred INTEGER NOT NULL DEFAULT 0`,
  ];
  for (const alterSql of additiveColumns) {
    try {
      await client.execute(alterSql);
    } catch {
      // Column already exists
    }
  }
}
