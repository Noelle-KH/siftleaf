# Siftleaf — 系統架構與技術設計文件（SAD）

| 項目 | 內容 |
|---|---|
| **產品名稱** | **Siftleaf** |
| **文件版本** | v1.5 |
| **核心技術棧** | TypeScript (Strict) / React / Node.js / SQLite (libSQL + Drizzle ORM) |
| **部署架構** | 輕量雲端託管（Cloudflare Pages + Render + Turso + Cloudflare R2，個人階段可 \$0/月運行） |
| **開發模式** | 嚴格 TDD（Hexagonal / Ports & Adapters 可測試架構） |

---

## 1. 架構目標與設計原則

1. **TDD 優先的可測試性（Testability First）**：後端採用 Ports & Adapters（六角架構）切分領域邏輯與基礎設施（DB、Object Storage、AI Provider、OAuth），所有核心邏輯可在無外部網路下以 `:memory:` SQLite 與 Fake Adapter 毫秒級執行單元與整合測試。
2. **輕量低成本且易於商業化演進**：MVP 採極低／零固定月費的輕量雲端託管；同時從第一天起全資料表落實 `user_id` 多租戶隔離，並內建 `ai_usage_ledger` 與 `QuotaGuard` 抽象層，未來切換為「平台內建 AI 額度訂閱制」無需重構核心表結構。
3. **大檔 PDF 效能與跨裝置穩定性**：≤ 100MB 掃描版 PDF 透過 HTTP Range Request 串流＋虛擬化頁面渲染（僅保留可視頁 ± 1 頁 Canvas），確保手機瀏覽器不 OOM（記憶體溢位）。
4. **共用型別與純函式引擎**：將 Zod 驗證契約、Obsidian 模板渲染引擎與 Markdown 產生器抽離至 `packages/shared`，前後端共享單一事實來源（Single Source of Truth），實現零延遲前端即時預覽與後端一致打包。

---

## 2. 系統高階架構圖

```mermaid
flowchart TB
  subgraph Client["前端 Web / Mobile RWD (React + TypeScript + Vite)"]
    UI["Design System UI (Light/Dark/Sepia + 4 Accents)"]
    EPUB["EPUB Engine (foliate-js / CFI + TextQuote)"]
    PDF["PDF Engine (PDF.js Virtualized + Crop Overlay)"]
    Preview["Obsidian Live Preview (packages/shared)"]
  end

  subgraph Edge["輕量雲端部署"]
    API["Node.js API Server (Fastify on Render)"]
    Auth["Google OAuth 2.0 + HttpOnly Session"]
    AI["AI Orchestrator (SSE Stream + Map-Reduce)"]
    Export["Obsidian Packager (Template + JSZip)"]
  end

  subgraph Data["資料與物件儲存"]
    DB[("SQLite / Turso libSQL (Drizzle ORM)")]
    R2[("Cloudflare R2 (EPUB / PDF / 截圖 PNG)")]
    LLM["BYOK AI Providers (OpenAI / Gemini / Claude)"]
  end

  UI --> API
  EPUB --> API
  PDF -->|"HTTP Range Request"| API
  Preview -.->|"共用純函式引擎"| Export
  API --> Auth
  API --> AI
  API --> Export
  API --> DB
  API --> R2
  AI -->|"SSE Streaming"| UI
  AI --> LLM
```

---

## 3. 技術選型與取捨分析（ADR 摘要）

| 層級 | 選用技術 | 選型理由（含 TDD 考量） |
|---|---|---|
| **Monorepo** | `pnpm` Workspaces | 安裝快速、嚴格依賴隔離，清楚劃分 `apps/web`、`apps/api`、`packages/shared`。 |
| **前端框架** | React 19 + Vite + TypeScript + Tailwind CSS v4 | 啟動與 HMR 極快，CSS Variables 直接映射 [02-DESIGN-SPEC.md](file:///c:/Document/Program/Reader/docs/02-DESIGN-SPEC.md) 的 Theme & Accent Tokens；採用 History API 輕量前端路由（`/library`、`/read/:bookId`、`/notes`、`/stats`、`/settings`）並將狀態拆分至專責 Custom Hooks（`useBooks`、`useAnnotations`、`useAiAssistant`），維持高可測試性與低耦合。 |
| **EPUB 閱讀引擎** | `jszip` OPF/Spine 解析器 + 結構化語意渲染（`epubParser.ts`） | 零額外 DOM/jQuery 依賴，支援分頁／連續捲動切換、正式 `nav.xhtml` / `toc.ncx` 層級縮排（排除內建目錄頁本身）與全文搜尋；章節解析保留 `text`（供搜尋、AI 摘要與劃線匹配）並產出安全語意區塊 `blocks`（`heading` / `paragraph` / `blockquote` / `list` / `image`，後續擴充 `table` 與註腳彈窗），不使用 `dangerouslySetInnerHTML`，從根源杜絕 XSS；書內插圖以 Blob URL 呈現並於卸載時 `revokeObjectURL`；搭配 `TextQuoteSelector`（`quote + prefix + suffix`）做精準定位。 |
| **PDF 閱讀引擎** | `pdfjs-dist`（Mozilla PDF.js） | 業界標準；原生支援電子版 TextLayer 選字與掃描版 Canvas 渲染、HTTP Range Request 串流載入、頁碼跳轉與符合寬度縮放；連續捲動模式結合 `IntersectionObserver` 與 `getVirtualizedPageWindow()` 僅掛載可視頁 ± 2 頁 Canvas（離屏頁保留預估尺寸佔位避免版面跳動與 OOM）；框選截圖以歸一化座標 `[0..1]` 儲存並於 Canvas 裁切高解析度 PNG 上傳。 |
| **後端框架** | Node.js 22 + **Fastify** + TypeScript | 原生支援 Schema 驗證與 SSE Streaming；內建 `fastify.inject()` 可在 TDD 整合測試中直接測試完整 HTTP 生命週期，無須綁定真實 Port。 |
| **資料庫與 ORM** | **SQLite**（`@libsql/client` + **Drizzle ORM**） | 100% SQLite 語法；本地開發用本地 `.db` 檔、TDD 測試用 `:memory:`、雲端部署直連 **Turso（libSQL）**，零維運且與本地行為完全一致。 |
| **物件儲存** | **Cloudflare R2**（S3 SDK，封裝於 `StoragePort`） | 10GB 免費額度且**零出口流量費（Egress = \$0）**，極適合頻繁串流 ≤ 100MB PDF 與截圖；本地與測試自動切換為 `LocalDiskStorage` / `InMemoryStorage`。 |
| **Obsidian 打包** | 自建輕量模板渲染器（`packages/shared`）+ `jszip` | 純函式設計，無危險 `eval`，支援 `{{var}}`、條件區塊與分組排序；可 100% 單元測試所有邊界字元與相對路徑圖片打包。 |
| **離線儲存抽象** | `LocalBookStorePort`（Web: IndexedDB / Mobile: Capacitor Filesystem + SQLite） | 統一前端快取與離線讀寫介面；Web 版先以 IndexedDB（LRU 上限）快取書籍二進位與離線變更佇列，行動端無縫切換為原生 Filesystem + SQLite。 |
| **Obsidian 同步外掛** | `packages/obsidian-plugin`（規劃中） | 輕量 Obsidian Community Plugin，透過 Personal Access Token（PAT）與 `GET /api/sync/obsidian` 增量同步整書筆記、原子卡片與圖片至 Vault，保留使用者手動編輯區塊。 |
| **行動端 App（方案 A）** | **Capacitor 6+（`apps/mobile`）**（規劃中） | 複用 85–90% `apps/web` 與 `packages/shared` 程式碼；透過原生外掛取得 iOS/Android **Share Extension**、**Keychain / Keystore**、**Filesystem + SQLite** 與**背景鎖屏 TTS**，單人即可同時維護 Web + iOS + Android。 |

---

## 4. 資料庫 Schema 設計（SQLite / Drizzle ORM）

> 全表採 `TEXT` 主鍵（UUIDv7，兼具時間排序性與分散式唯一性），時間戳統一存 ISO-8601 UTC 或 Unix Epoch（毫秒整數），所有使用者資料強制附帶 `user_id` 索引以落實多租戶隔離。

```mermaid
erDiagram
  users ||--o{ sessions : has
  users ||--|| user_preferences : has
  users ||--o{ user_ai_configs : configures
  users ||--o{ ai_usage_ledger : tracks
  users ||--o{ books : owns
  users ||--o{ tags : creates
  users ||--o{ export_templates : defines
  books ||--o{ annotations : contains
  books ||--o{ reading_sessions : logs
  books ||--o{ book_tags : tagged_with
  tags ||--o{ book_tags : applied_to
```

### 核心資料表欄位定義

| 資料表 | 核心欄位 | 說明與索引設計 |
|---|---|---|
| `users` | `id` (PK), `google_sub` (UNIQUE), `email`, `name`, `avatar_url`, `plan_tier` (`'free' \| 'pro'`), `created_at` | 對應 `FR-01`，預留 `plan_tier` 供未來商業化擴充。 |
| `sessions` | `id` (PK, hashed token), `user_id` (FK), `expires_at`, `created_at` | HttpOnly Cookie 對應之伺服器端 Session，支援主動登出撤銷。 |
| `user_preferences` | `user_id` (PK/FK), `theme` (`'light'\|'dark'\|'sepia'`), `accent_color` (`'sage'\|'blue'\|'amber'\|'mono'`，預設 `'sage'`), `font_family`, `reading_mode` (`'paginated'\|'scrolled'`), `font_size` (`14–28`), `line_height` (`1.4–2.2`), `highlight_palette_json`, `updated_at` | 儲存外觀、字體、預設閱讀模式、字級行距與自訂 5 色語意螢光筆名稱／順序（`FR-04`, `FR-07`）；前端 `AppearanceProvider` 同步映射至 `--reader-font-size`、`--reader-line-height` CSS Variables。 |
| `user_ai_configs` | `id` (PK), `user_id` (FK), `provider`, `base_url`, `model`, `encrypted_api_key`, `iv`, `auth_tag`, `is_active`, `created_at` | BYOK API Key 採 AES-256-GCM 加密儲存（`FR-01`, `FR-08`）。 |
| `ai_usage_ledger` | `id` (PK), `user_id` (FK), `billing_source` (`'byok'\|'platform_quota'`), `provider`, `model`, `feature`, `prompt_tokens`, `completion_tokens`, `created_at` | 記錄 Token 消耗，MVP 供使用者檢視 BYOK 用量，未來直接銜接商業化配額計費。 |
| `books` | `id` (PK), `user_id` (FK), `title`, `author`, `format` (`'epub'\|'pdf'`，規劃擴充 `'article'`), `status` (`'inbox'\|'later'\|'archive'`), `is_starred` (`0\|1`), `area`, `storage_key`, `cover_key`, `source_url` (規劃中), `file_size_bytes`, `total_pages`, `progress_percent`, `last_location`, `summary_markdown`, `last_read_at`, `created_at` | 索引 `(user_id, status, last_read_at DESC)`；`area` 預設對應 Obsidian 領域名稱如 `Finance & Trading`。 |
| `tags` / `book_tags` | `tags(id, user_id, name)` UNIQUE `(user_id, name)`；`book_tags(book_id, tag_id)` | 自訂分類與多標籤篩選（`FR-02`）。 |
| `annotations` | `id` (PK), `user_id` (FK), `book_id` (FK), `type` (`'highlight'\|'pdf_crop'`), `color_key`, `chapter_title`, `location`, `text_quote`, `text_prefix`, `text_suffix`, `crop_rect_json`, `image_storage_key`, `note_markdown`, `review_next_at` (規劃中), `review_interval_days` (規劃中), `review_archived` (規劃中), `created_at`, `updated_at` | 索引 `(user_id, book_id, created_at)`；同時承載文字劃線與 PDF 區域截圖筆記（`FR-05`, `FR-07`, `FR-12`）。 |
| `reading_sessions` | `id` (PK), `user_id` (FK), `book_id` (FK), `started_at`, `ended_at`, `duration_seconds` | 索引 `(user_id, started_at)`；支撐今日／本週／本月／累計閱讀時間統計（`FR-03`）。 |
| `export_templates` | `id` (PK), `user_id` (FK), `name`, `mode` (`'book_note'\|'atomic_card'`), `template_body`, `group_by` (`'chapter'\|'color'`), `image_path_prefix`, `is_default`, `created_at` | 儲存使用者自訂 Obsidian 匯出模板（`FR-09`）。 |
| `ai_prompt_templates` *(規劃中)* | `id` (PK), `user_id` (FK), `name`, `system_prompt`, `user_prompt_template`, `scope`, `sort_order`, `created_at` | 儲存使用者自訂 AI Prompt 模板，供浮動工具列與側欄一鍵觸發（`FR-08`）。 |
| `api_tokens` *(規劃中)* | `id` (PK), `user_id` (FK), `name`, `token_hash`, `last_used_at`, `created_at`, `revoked_at` | 儲存 Personal Access Token（PAT）雜湊，供 Obsidian Plugin 與自動化工具認證（`FR-09`）。 |

---

## 5. 關鍵子系統設計

### 5.1 認證與資安設計（Google OAuth + BYOK 加密）
- **登入流**：Web 版採用標準 Authorization Code Flow + PKCE（`state` 與 `code_verifier` 存於短效 HttpOnly Cookie）。驗證成功後建立 `sessions` 紀錄，簽發 `HttpOnly; Secure; SameSite=Lax` Cookie。
- **行動端與外部整合雙軌認證（規劃中）**：`auth-guard.ts` 擴充支援 `Authorization: Bearer <token>`（與 Web Cookie 並行）。行動端透過 ASWebAuthenticationSession（iOS）/ Chrome Custom Tabs（Android）完成 Google OAuth 後由 Deep Link（`siftleaf://auth/callback`）回傳並存入 Keychain / Keystore；Obsidian Plugin 則使用可隨時撤銷的雜湊 PAT（`api_tokens`）。
- **多租戶授權守衛（Tenant Guard）**：所有業務 Service 方法簽章強制接收 `userId: string`，所有 SQL 查詢皆於 `WHERE` 條件鎖定 `eq(table.userId, userId)`，杜絕 IDOR 越權存取。
- **BYOK 密鑰保護**：透過環境變數 `MASTER_ENCRYPTION_KEY`（32-byte）以 `crypto.createCipheriv('aes-256-gcm', ...)` 加密 API Key；API 回傳設定時僅回傳 `maskedKey`（例如 `sk-proj-...8a2f`），嚴禁回傳明文或寫入 Log。

### 5.2 檔案上傳與 PDF Range 串流機制
- **上傳限制**：後端驗證 MIME Type 與 Magic Bytes（EPUB 為 ZIP `PK..` 含 `mimetype`；PDF 為 `%PDF-`）且單檔 `≤ 100MB`，避免惡意檔案或超限檔案。
- **前端批量上傳佇列（Bounded Concurrency）**：沿用既有單檔 `POST /api/books` 端點，前端採限流並發佇列（`CONCURRENCY = 2`）透過 `XMLHttpRequest`（`upload.onprogress`）回報單檔即時上傳百分比進度；於送出前執行前端預檢（副檔名、100MB 上限、佇列去重）與既有書庫重複書籍阻擋檢查，批次完成後保留彈窗顯示每本上傳狀態與結果摘要（失敗時支援一鍵重試），同時避免單一大請求造成伺服器記憶體溢位（OOM），且上傳過程不提前觸發閱讀器背景檔案下載。
- **受保護檔案存取**：前端不直接存取公開 R2 URL，而是請求 `GET /api/books/:id/file`（驗證 `user_id` 後，由後端轉發 `Range` Header 串流 R2 物件，或核發短效 5 分鐘 Presigned URL）。PDF.js 自動利用 `Accept-Ranges: bytes` 僅拉取當前閱讀頁所需之位元組區塊。
- **PDF 區域截圖與劃線定位**：
  - 使用者在前端 Canvas 拖曳框選區域 → 前端於高 DPI 離屏 Canvas 裁切出 PNG Blob → `POST /api/books/:id/annotations/crop`（`multipart/form-data`，附帶 `page`, `cropRect`, `colorKey`, `noteMarkdown`）→ 後端存至 R2 `users/{userId}/crops/{annotationId}.png` 並寫入 `annotations`。
  - 文字劃線統一記錄真實位置（EPUB／文字模式為 `chapter:<chapterId>`、電子版 PDF 文字層選字為 `page:<pageNum>`），點擊側欄筆記卡片時依 `location` 精準跳轉回對應章節或 PDF 頁碼。

### 5.3 AI 閱讀輔助引擎（BYOK + 商業化配額抽象）
- **統一介面 `AiProviderPort`**：
  - `streamChat(messages, config): AsyncIterable<string>`（供選段即時解釋／翻譯／提問與摘要使用；後端 `apps/api/src/routes/ai.ts` 採真實 HTTP Chunked **SSE 串流**逐段推送，前端以 `ReadableStream` + `TextDecoder` 即時渲染，不緩衝至結束才回傳）
  - `completeJson<T>(prompt, schema, config): Promise<T>`（供原子卡片批次拆解與結構化筆記生成使用，透過 Zod 嚴格驗證輸出結構，結果直接驅動 `ObsidianExportModal` 形態 B 預覽與匯出）
  - `ocrImage(imageBuffer, mimeType, config): Promise<string>`（供 PDF 截圖 OCR 與整份圖片 PDF 轉文字使用）
- **長書摘要 Map-Reduce 管線**：
  1. 依章節切分文字並計算預估 Token 數（超過單次上下文上限則自動分段）。
  2. **Map**：逐章節生成結構化重點（可快取於伺服器避免重複花費 BYOK Token）。
  3. **Reduce**：彙整各章重點產出全書摘要與核心脈絡。
- **商業化配額預留**：所有 AI 呼叫皆經過 `AiExecutionService` → `QuotaGuard.check(userId)`（MVP BYOK 模式直接放行；未來 `platform_quota` 模式檢查月度額度）→ 呼叫完成後寫入 `ai_usage_ledger`。

### 5.4 Obsidian 客製化匯出與打包引擎（`packages/shared`）
- **預設內建兩組對齊 `C:\Personal` 的模板**（使用者可任意複製修改）：
  1. **形態 A（整書知識筆記）**：自動填入 YAML Frontmatter（`tags`, `area`, `source`, `progress`）、`領域：[[{{area}}]]`、`## 整書總結`、依章節或螢光筆語意分組的 Obsidian Callout（`> [!tip]`）＋個人心得＋PDF 截圖相對路徑 `![]({{image_path}})`、以及 `## 復盤與可拆成卡片的洞見`。
  2. **形態 B（原子卡片批次匯出）**：將使用者勾選的劃線／心得交由 AI 依 `Card.md` 結構（`tags`、`# {{title}}`、`## 核心觀點`、`## 延伸連結`、`## 來源`）生成多張草稿，前端可逐張檢視與微調文字後，一次打包多份 `.md` 與相關圖片成 `.zip`。
- **圖片相對路徑規則**：預設前綴 `assets/{{book_slug}}/`，檔名採安全 slug（`fig-01.png`），解壓至 Obsidian Vault 後不須手動修改任何路徑即可直接顯示圖片。

### 5.5 離線快取、同步與行動端架構（PWA + Capacitor 方案 A，規劃中）
- **本地快取抽象 `LocalBookStorePort`**：
  - Web / PWA：使用 IndexedDB 儲存已開啟書籍二進位（含 LRU 容量上限）與 `pending_mutations` 離線同步佇列。
  - Mobile（Capacitor `apps/mobile`）：使用 `@capacitor/filesystem`（原生沙盒目錄，突破 WebView IndexedDB 限制）與 `@capacitor-community/sqlite` 儲存離線書庫與劃線佇列；恢復連線後依 `updatedAt` 採 Last-Write-Wins 冪等重放同步。
- **行動端系統整合（M15.1–M15.4）**：
  - **M15.1 殼層與認證**：初始化 `apps/mobile`、Bearer Auth、Deep Link OAuth、Safe Area 與 Status Bar 主題聯動。
  - **M15.2 原生離線書庫**：切換 `LocalBookStorePort` 至 Filesystem + SQLite，支援離線下載與斷網同步。
  - **M15.3 原生加值**：iOS Share Extension / Android Intent Filter（接收 URL / EPUB / PDF）、背景鎖屏 TTS 音訊與 Media Controls。
  - **M15.4 發布**：Android 簽章 AAB/APK 與 iOS TestFlight 建置發布。

---

## 6. REST API 契約總覽（MVP）

| 模組 | Method & Path | 說明 |
|---|---|---|
| **Health** | `GET /api/health` | Render 健康檢查與冷啟動喚醒端點（無需認證，回傳 `{ status: "ok" }`） |
| **Auth** | `GET /api/auth/google` / `GET /api/auth/google/callback` | Google OAuth 2.0 登入與回調 |
| | `GET /api/auth/me` / `POST /api/auth/logout` | 取得當前使用者／登出撤銷 Session |
| **Preferences** | `GET /api/preferences` / `PATCH /api/preferences` | 讀寫主題、強調色、字體與 5 色語意螢光筆設定 |
| **Books** | `GET /api/books?status=&area=&tag=&format=&q=` | 書庫列表查詢（支援多維篩選與排序） |
| | `POST /api/books` (`multipart/form-data`) | 上傳 EPUB / PDF（≤ 100MB）並解析中繼資料 |
| | `GET /api/books/:id` / `PATCH /api/books/:id` / `DELETE /api/books/:id` | 讀取詳情／更新狀態、領域、標籤、整書總結／刪除書籍與關聯檔案 |
| | `GET /api/books/:id/file` / `GET /api/books/:id/cover` | 受保護檔案串流（支援 `Range` Header）與封面讀取 |
| **Progress & Stats** | `PUT /api/books/:id/progress` | 同步閱讀位置（CFI / 頁碼）與進度百分比 |
| | `POST /api/reading-sessions` / `GET /api/stats?range=week\|month\|all` | 記錄活躍閱讀時長／取得閱讀統計儀表板資料 |
| | `GET /api/stats/ai-usage` | 取得當前使用者之 BYOK AI Token 用量彙總（今日／本月／累計 Prompt & Completion Tokens） |
| **Annotations** | `GET /api/annotations?q=&color=` | 跨書搜尋當前使用者所有劃線與心得（回傳含書名與定位資訊，供全域筆記庫跳轉） |
| | `GET /api/books/:id/annotations` | 取得本書所有劃線與 PDF 截圖筆記 |
| | `POST /api/books/:id/annotations` / `POST /api/books/:id/annotations/crop` | 新增文字劃線／新增 PDF 區域截圖筆記 |
| | `PATCH /api/annotations/:id` / `DELETE /api/annotations/:id` | 更新顏色或心得／刪除筆記（含清理 R2 截圖） |
| | `GET /api/annotations/:id/image` | 受保護讀取 PDF 截圖 PNG |
| **AI (BYOK)** | `GET /api/ai/config` / `PUT /api/ai/config` / `POST /api/ai/config/test` | 讀寫加密 BYOK 設定（回傳遮罩 Key）與連線測試 |
| | `POST /api/ai/assist` (SSE) | 選段即時解釋／翻譯／提問（Streaming） |
| | `POST /api/ai/summarize` (SSE) | 章節摘要／全書摘要（Map-Reduce） |
| | `POST /api/ai/synthesize` | 整合全書劃線與心得為結構化筆記，或拆解為原子卡片 JSON 草稿 |
| | `POST /api/ai/ocr` / `POST /api/ai/ocr-page` | 對 PDF 截圖筆記或單頁圖片執行 Vision AI OCR 文字辨識 |
| **Obsidian Export** | `GET /api/export-templates` / `POST` / `PATCH /:id` / `DELETE /:id` | CRUD 自訂匯出模板 |
| | `POST /api/books/:id/export` | 依所選形態（A 整書 / B 原子卡片）回傳 `.md` 或含圖片相對路徑的 `.zip` |
| **Phase 2 擴充端點** *(規劃中)* | `POST /api/books/import-url` | 抓取並清洗網頁正文匯入 Inbox（含 SSRF 防護） |
| | `GET/POST/PATCH/DELETE /api/ai/prompts` | CRUD 使用者自訂 AI Prompt 模板 |
| | `GET/POST/DELETE /api/tokens` / `GET /api/sync/obsidian?since=` | PAT 簽發撤銷與 Obsidian Plugin 增量同步 |
| | `GET /api/review/daily` / `POST /api/review/:annotationId` | Daily Review 每日推送與 SM-2 間隔重複狀態更新 |

---

## 7. Monorepo 專案目錄結構規劃

```text
siftleaf/
├── docs/                           # 產品開發週期（PDLC）核心文件
│   ├── 01-PRD.md
│   ├── 02-DESIGN-SPEC.md
│   ├── 03-ARCHITECTURE.md
│   ├── 04-TEST-PLAN.md
│   └── 05-GIT-WORKFLOW.md
├── packages/
│   ├── shared/                     # 前後端共用純函式與型別（最高 TDD 覆蓋率目標）
│   │   └── src/
│   │       ├── schemas/            # Zod API & Domain Schemas
│   │       ├── obsidian/           # 模板渲染引擎、slugify、相對路徑產生器
│   │       └── constants/          # 預設主題、4 色 Accent、5 色語意螢光筆
│   └── obsidian-plugin/            # (規劃中) Obsidian 自動背景同步外掛
├── apps/
│   ├── api/                        # Node.js + Fastify + Drizzle SQLite 後端
│   │   └── src/
│   │       ├── domain/             # Ports（StoragePort, AiProviderPort, CryptoPort）與領域規則
│   │       ├── services/           # 業務服務（BookService, AnnotationService, AiService, ExportService）
│   │       ├── infra/              # Adapters（Turso/SQLite, R2/LocalDisk, OpenAI/Gemini/Claude）
│   │       ├── routes/             # Fastify HTTP Routes + Auth Middleware
│   │       └── db/                 # Drizzle Schema & Migrations
│   ├── web/                        # React + Vite + Tailwind CSS v4 前端
│   │   └── src/
│   │       ├── design-system/      # CSS Token Variables + 基礎元件（Button, Badge, Kbd...）
│   │       ├── features/
│   │       │   ├── library/        # 書庫、上傳、狀態與標籤篩選
│   │       │   ├── reader/         # Focus Layout、EPUB Engine、PDF Engine + Crop、快捷鍵
│   │       │   ├── annotations/    # HighlightToolbar、側欄筆記、整書總結
│   │       │   ├── ai/             # AI 助手側欄、SSE 串流、BYOK 設定
│   │       │   ├── export/         # Obsidian 雙形態匯出彈窗與即時預覽
│   │       │   └── stats/          # 閱讀時間與進度統計儀表板
│   │       └── lib/                # API Client、Session Guard
│   └── mobile/                     # (規劃中) Capacitor 行動端 App（iOS / Android）
├── package.json
└── pnpm-workspace.yaml
```

---

## 8. 評審檢查清單（Architecture Sign-off Checklist）

進入第四階段（測試策略與 TDD 開發規範）前，請確認：
- [x] 輕量雲端託管組合已鎖定為 **Cloudflare Pages（前端）+ Render（Node.js 後端）+ Turso（SQLite）+ Cloudflare R2（檔案儲存）**；前端載入時對 Render Free 冷啟動提供友善「伺服器喚醒中」狀態提示。
- [x] 資料表設計（含 `user_id` 隔離、AES-256-GCM BYOK 加密、`ai_usage_ledger` 商業化預留）與 REST API 契約已確認，完整覆蓋所有 MVP 需求。
- [x] EPUB（`foliate-js` + CFI/TextQuote）與 PDF（PDF.js Range Request 虛擬化 + 歸一化座標截圖）技術策略已確認。
