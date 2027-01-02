# Changelog

All notable changes to **Siftleaf** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.6.0] - 2027-01-02

### Added
- **多檔批量上傳與即時進度追蹤**（`uploadQueue.ts`、`useBooks.ts`、`UploadBookModal.tsx`、`LibraryView.tsx`、`e2e/batch-upload.spec.ts`）：
  - 上傳彈窗支援多選與拖放累加檔案，書庫頁亦支援直接拖放檔案開啟上傳彈窗並自動帶入佇列。
  - 依選取數量自適應單檔／批次介面：批次模式支援共用領域／標籤、就地微調各書書名、移除單項與背景解析 EPUB 中繼資料。
  - 前端預檢（副檔名、100MB 上限、佇列去重）與既有書庫重複書籍阻擋（忽略大小寫書名或同格式＋檔案大小比對，統一顯示精簡「重複書籍・已阻擋」標籤與懸停書名提示）。
  - 採限流並發（`CONCURRENCY = 2`）呼叫 `POST /api/books` 與 `XMLHttpRequest` `upload.onprogress` 單檔即時進度條；批次完成後保留彈窗顯示結果摘要直至點擊「完成並關閉」，失敗時支援一鍵重試失敗項目。
- **開發規範強化**（`AGENTS.md`、`.agents/skills/tdd-feature/SKILL.md`、`.agents/skills/milestone-release/SKILL.md`、`docs/04-TEST-PLAN.md`）：新增 Docs-First Rule、防呆／非同步邊界對齊檢查、UI 視覺自檢（滿版遮罩／長文字截斷／共用元件）、Windows 雙端開發伺服器健康檢查，以及 Playwright E2E 獨立暫存資料庫與儲存目錄隔離（`e2e/clean-tmp.mjs`、`e2e-tmp.db` / `e2e-tmp-storage/`）。
- **共用元件重構**（`UploadFileCard.tsx`）：抽離單檔與批次模式共用的檔案卡片元件，確保版面與移除按鈕位置結構一致。
- **品牌 Favicon**：新增 `apps/web/public/favicon.svg`（Figma 折頁 Leaf Logo）並掛載至 `index.html`。
- **閱讀器與全站體驗優化**：
  - 預設強調色改為鼠尾草綠（`sage` / `#059669`，含 Logo 與 Favicon）；未登入時登入頁自動跟隨系統深色／淺色設定。
  - 書庫新增星號標記（`is_starred`），支援星號置頂排序與「★ 僅看星號」快速篩選。
  - 支援跨章節 EPUB 註腳解析，正文上標與章末注釋皆採縮小字體渲染，註腳彈窗附「前往注釋處」跳轉連結。
  - 移除 `DEMO_CHAPTERS` 範例假書改為自動開最近一本或空狀態引導；加寬 `Aa` 閱讀外觀彈窗間距並解除 `AppearanceProvider` 字級／行距夾限（`14–28px`、`1.4–2.2`）；取消高頻劃線 Toast 改將狀態提示移至底部置中 2.5 秒自動消失；「回到頂端」按鈕改為捲動超過 300px 才顯示。
  - 修正分頁模式切換上／下一章未回到頂端的問題（`scrollTop = 0`）。
  - 新增閱讀器鍵盤上下捲動支援（`↑`/`↓` 平滑捲動、`PageUp`/`PageDown` 與 `Space`/`Shift+Space` 翻屏捲動，並更新 `?` 快捷鍵速查表）。
  - 新增「跟隨系統（`system`）」主題模式並設為新帳號預設，未登入與登入後皆可即時跟隨作業系統 `prefers-color-scheme` 切換（不覆蓋既有帳號設定）。
  - 書庫卡片（清單與書架檢視）統一精簡為 3 個操作控制項（星號 `★`、狀態下拉選單、`⋯` 更多操作選單），並將「標記已讀完（100%）」與「重設進度（0%）」拆分為獨立選項，即時同步完讀統計。

### Changed
- **架構重構與核心 Hook 測試補強**：將 `ReaderShell.tsx` 拆出 `ReaderAppearancePopover`、`ReaderFootnotePopover`、`ReaderMarkPopover`、`ReaderShortcutsModal` 4 個獨立子元件；補齊 `useAnnotations`、`useAiAssistant`、`useBooks` 與 `bookCache` 單元測試（`@siftleaf/web` 行覆蓋率提升至 91.87%）。

### Fixed
- 修正 `UploadBookModal` 渲染於 `space-y-6` 容器內導致全螢幕遮罩底部出現 24px 破板的問題，並強化整個彈窗區域與遮罩的拖放事件處理。
- 修正批量上傳期間 `selectedBookId` 變動觸發書庫頁背景搶下載 EPUB 的競態條件，並於彈窗關閉時完整重設佇列狀態。
- 修正 EPUB 閱讀進度改採全書字數加權（`computeWeightedBookProgress`），解決前置短章節導致百分比暴衝的問題，並將閱讀時間標籤統一為「本書閱讀預計 X 分鐘」。
- 修正 `ByokSettingsCard` 密碼輸入框補上 `autoComplete="new-password"`，消除瀏覽器 DevTools `[DOM] Input elements should have autocomplete attributes` 警告。

## [1.5.0] - 2026-12-20

### Added
- **M12 深度書籍閱讀體驗打磨**：
  - **精準劃線錨點與跨樣式高亮**（`packages/shared` `projectHighlightsOntoRuns`、`ReaderShell.tsx`）：選字時擷取前後 32 字元寫入 `text_prefix` / `text_suffix`，支援跨 `strong` / `em` / `code` 行內標籤與同段重複句子的精準高亮。
  - **EPUB 表格、註腳彈窗與閱讀時間預估**（`epubParser.ts`、`ReaderShell.tsx`、`estimateReadingMinutes`）：安全解析並渲染 `<table>`、點擊行內註腳參照彈出浮動註腳卡片（支援 `Esc` 關閉），並於工具列與底部閱讀 HUD 顯示本章預估剩餘時間。
  - **自動封面／Metadata 擷取與書架檢視**（`extractEpubMetadata`、`POST /api/books`、`GET /api/books/:id/cover`、`UploadBookModal.tsx`、`LibraryView.tsx`）：上傳 EPUB 自動帶入書名／作者／封面，提供多租戶隔離之封面端點與「清單 / 書架」網格切換。
  - **IndexedDB 本地書籍快取（LRU）**（`apps/web/src/lib/bookCache.ts`）：以 `bookId:fileSizeBytes` 快取已開啟書籍二進位（預設 300MB LRU 上限），二次開書免重複下載，刪書時同步清理。
  - **擴充「Aa 外觀設定」與閱讀 HUD**：字級擴充至 `14px–28px`、行距 `1.4–2.2`，新增強調色切換、欄寬（`56ch` / `66ch` / `80ch` / `100%`）、段落間距、靠左／左右對齊、字距微調與重設排版，並於底部新增極簡閱讀 HUD。

### Fixed
- 修正筆記卡片點擊「跳轉」只回到章節頂端而未定位至目標 `<mark>` 的問題（帶入 `annotationId` 捲動置中並短暫顯示強調色外框）。
- 修正閱讀器標題（`h1`/`h2`/`h3`）採固定 `rem` 導致內文字級放大時比標題大的問題，改為相對正文的 `em` 比例（`1.55em` / `1.28em` / `1.12em`）。
- 修正 `App.tsx` 中 `loadWorkspaceData` 依賴 `route.bookId` / `selectedBookId` 導致切換書籍或分頁時重新拉取 `/api/books` 覆寫即時進度的問題。
- 對齊 `.agents/skills/tdd-feature` 與 `milestone-release` 規範至 `M0–M15+` 並強化保留已合併分支原則。

## [1.4.0] - 2026-12-11

### Added
- **M11 進階 EPUB 排版與跨書全域筆記庫**：
  - `epubParser` 與 `ChapterBlock` 擴充支援行內格式（`strong`／`em`／`code`）安全解析與 EPUB ZIP 內插圖 Blob URL 還原（切換書籍／卸載自動呼叫 `revokeEpubObjectUrls` 釋放記憶體）。
  - `ReaderShell` 支援在閱讀畫布直接點擊既有螢光筆 `<mark>` 彈出精簡快速編輯浮層（一鍵改色、快速編輯心得、刪除劃線）。
  - 後端新增多租戶隔離之 `GET /api/annotations?q=&color=` 跨書查詢端點；前端新增 `/notes` 路由與 `GlobalNotesView` 跨書全域筆記庫，支援關鍵字與 5 色語意檢索並一鍵開書跳轉原文位置。
- **M10 Obsidian 自訂模板、書庫標籤與 AI 用量閉環**：
  - 新增 `GET /api/stats/ai-usage` 多租戶隔離端點與 `AiUsageStatsSchema`，並在 `StatsDashboard` 呈現「BYOK AI 用量統計」（今日／本月／累計 Tokens 與請求次數）。
  - 書庫（`LibraryView`）新增格式篩選（EPUB / PDF）、`#標籤` chips 篩選與書籍卡片行內編輯（書名／作者／Area／多標籤）。
  - 設定頁新增「常用領域 (Area) 與標籤 (Tag)」管理（`TaxonomySettingsPanel`，持久化至 `user_preferences`），並在 `UploadBookModal` 與 `LibraryView` 編輯表單提供一鍵套用快捷按鈕；`POST /api/books` 同步支援上傳時直接寫入 `area` 與 `tags`。
  - 設定頁新增「Obsidian 自訂匯出範本」管理面板（`ExportTemplatesPanel` 串接 `/api/export-templates` CRUD），`ObsidianExportModal` 支援形態 A 切換自訂範本即時預覽，以及形態 B 每張原子卡片勾選排除與標題／標籤／核心觀點行內編修。
- **M9 架構體質、URL 路由與大檔 PDF 虛擬化**：
  - 導入輕量 History API URL 路由（`apps/web/src/lib/router.ts`），支援 `/library`、`/read/:bookId`、`/stats`、`/settings` 重新整理保留當前書籍與瀏覽器上一頁／下一頁導覽。
  - 將 `App.tsx` 業務狀態拆分為 `useBooks`、`useAnnotations` 與 `useAiAssistant` 三支專責 Hooks，提升可維護性與可測試性。
  - `PdfReaderCanvas` 連續捲動模式導入 `IntersectionObserver` + `getVirtualizedPageWindow()` 真虛擬化，僅掛載可視頁 ± 2 頁 Canvas 並以預估尺寸佔位卸載離屏頁。
  - 首次載入超過 2 秒自動顯示 Render 雲端伺服器冷啟動友善喚醒提示。
  - 新增 `.github/workflows/ci.yml` 自動化 CI 品質閘道（`typecheck`、`lint`、`test:coverage`、`build`）。

### Changed
- `tokens.css` 補上 `color-scheme: light / dark` 主題對齊並隱藏 `<input type="number">` 原生白色微調箭頭，優化深色模式表單視覺一致性。

## [1.3.0] - 2026-12-11

### Added
- **M8（Phase C）BYOK AI 真串流與完整體驗整合**：
  - **前後端真串流 SSE**（`apps/api/src/routes/ai.ts`、`apps/web/src/lib/sse.ts`）：後端升級為 `Readable.from` 即時串流推送，前端以 `ReadableStream` + `TextDecoder` 逐段即時呈現 AI 回覆。
  - **選字浮動工具列擴充**（`HighlightToolbar.tsx`）：新增「**翻譯**」與行內「**提問**」輸入框，並加入視窗邊界防溢出定位、不換行排版與點擊外部／取消選取自動收合。
  - **右側 AI 助手完整串接**（`App.tsx`）：新增「**本章摘要**」、「**全書摘要（Map-Reduce）**」、「**AI 拆解原子卡片**」（真實草稿直送 `ObsidianExportModal` 形態 B），以及 AI 回覆「**存入筆記**」與「**填入整書總結**」一鍵動作。
  - **多供應商 BYOK 設定與連線測試**（`ByokSettingsCard.tsx`）：支援切換 OpenAI / Google Gemini / Anthropic Claude / OpenAI 相容自訂端點（含 `Base URL` 與 `POST /api/ai/config/test` 連線測試）。
- **M7（Phase B）核心閱讀排版與筆記閉環**：
  - **EPUB 語意排版安全保留**（`packages/shared` `ChapterBlock`、`epubParser.ts`、`ReaderShell.tsx`）：解析並渲染 `h2`/`h3`、`p`、`blockquote`、`ul`/`ol` 結構，剝除 `<script>`／`<style>` 並維持 `<mark>` 螢光筆高亮。
  - **原版 PDF 選字劃線、符合寬度與頁碼跳轉**（`PdfReaderCanvas.tsx`）：電子版 PDF 透明文字層反白選字支援彈出浮動 `HighlightToolbar`，並新增「頁碼直接輸入跳轉」與「符合寬度（Fit Width）」縮放控制。
  - **筆記就地編輯與跳轉原文**（`NoteItemCard.tsx`、`App.tsx`）：側欄筆記卡片支援就地編輯心得、更換 5 色語意標籤（`PATCH /api/annotations/:id`）與點擊跳轉對應章節／PDF 頁碼（記錄真實 `chapter:<id>`／`page:<N>` 位置）。
  - **Mobile RWD 覆蓋式抽屜側欄與極簡主題捲動軸**（`ReaderShell.tsx`、`tokens.css`）：`< 768px` 側欄改以閱讀區內覆蓋式抽屜＋半透明遮罩呈現；全站套用隨 Light / Dark / Sepia 自適應的 `6px` 細圓角極簡捲動軸。
- **M6（Phase A）整體使用感與互動打磨**：
  - 閱讀器工具列新增「**Aa 外觀設定**」即時浮層，支援當下切換主題（淺色／深色／暖紙）、字體（無襯線／明體）、字級（`16–22px`）與行距（`1.6–2.0`），並與 `AppearanceProvider` CSS Variables 及後端偏好設定即時同步。
  - 閱讀器工具列下方新增 `2px` 閱讀進度條；上傳彈窗、快捷鍵速查表、外觀浮層與 Obsidian 匯出彈窗全面支援 `Esc` 鍵與點擊遮罩關閉。
  - 書庫新增「**全部**」分頁、排序（最近閱讀／閱讀進度／書名 A→Z）、格式 Badge（`EPUB`/`PDF`）、視覺進度條與空書庫上傳 CTA；書籍與筆記刪除均改為**二次確認**防誤刪。
  - `UploadBookModal` 補齊 **Drag & Drop 拖放上傳** 與「上傳完成後立即開啟閱讀」選項。
  - `ObsidianExportModal` 升級為置中大彈窗，新增「**一鍵複製 Markdown**」，下載檔名改採書名 slug（`<slug>.md` / `<slug>-cards.zip`）。
  - 設定頁主題與強調色改為中文語意名稱與色票圓點預覽。

### Fixed
- 修正圖片／連續捲動 PDF 開啟或從純文字模式切回原版 PDF 時先閃現第 1 頁再跳轉進度的問題（改於載入時預留基準頁面高度並以 `useLayoutEffect` 在繪製前同步捲動定位）。
- 修正切換書籍時 `BookSummaryEditor` 殘留上一本書領域與總結內容的狀態同步問題。
- 修正 `ReaderShell` 段落行高覆蓋 `--reader-line-height` CSS Variable 的問題。
- 修正 `playwright.config.ts` 未設定 `workers: 1` 導致 Desktop／Mobile E2E 並行競爭本地帳號偏好設定的問題，並補上自動 `webServer` 起停設定。
- 修正選字浮動工具列靠近頁面右邊緣時被擠壓換行，以及取消選取後未自動收合的問題。

## [1.2.0] - 2026-12-09

### Added
- **正式雲端轉接器與跨網域部署就緒**：
  - **`CloudflareR2Storage`**（`apps/api/src/infra/r2-storage.ts`）：實作 S3 相容 `StoragePort`（`put` / `get` / `getRange` / `delete`），正式環境自動啟用 R2 私有 Bucket 串流。
  - **`RealByokAiProvider`**（`apps/api/src/infra/byok-ai-provider.ts`）：實作 OpenAI、OpenAI-Compatible、Gemini 與 Claude 真實 BYOK 呼叫，支援連線測試、SSE 串流對話、結構化 JSON 與 Vision 圖片 OCR。
  - **跨網域部署支援**：後端新增 `APP_ORIGIN` CORS 憑證白名單與 `OPTIONS` 預檢、正式環境 `SameSite=None; Secure` Session Cookie 與 `MASTER_ENCRYPTION_KEY` 非全零強制檢查；前端新增 `apps/web/src/lib/api.ts`（`VITE_API_BASE_URL`）。
  - 更新 `.env.example` 與 `docs/06-DEPLOYMENT.md` 完整部署指引。

## [1.1.0] - 2026-12-09

### Added
- **完整本地工作台與真實書籍解析**：
  - 實作 `LocalDiskStorage`、Vite `/api` 代理與本地開發 OAuth 流程，支援端到端實機互動測試。
  - 整合 `pdfjs-dist` 真實 PDF 渲染（`PdfReaderCanvas`）、透明文字選取層、PDF Outline／頁碼動態目錄、拖曳區域截圖與 `jszip` 真實 EPUB 章節解析（`epubParser`）。
  - 新增 **整份圖片 PDF 轉文字（OCR Text View）**（`/api/ai/ocr`、`/api/ai/ocr-page` 與 `convertPdfToTextChapters`），支援依座標重組易讀段落、進度雙向同步（`page:<N>` ↔ `pdf-text:<N>`）、章節快取與重開自動還原。
  - 新增預設閱讀模式偏好（`paginated` 分頁／`scrolled` 連續捲動），並於 `UploadBookModal` 支援實際 EPUB／PDF 上傳。
  - 新增 Playwright E2E 完整使用者旅程測試（`e2e/mvp-journey.spec.ts`），涵蓋 Desktop `1440×900` 與 Mobile `390×844` 共 6 條端到端旅程。

### Changed
- **閱讀介面與排版體驗優化**：
  - 還原 Figma 設計稿品牌 Logo（`Logo / A`）並修復明體／無襯線字體切換（`data-font`）。
  - 閱讀器升級為固定視窗三欄獨立捲動架構，頂部導覽列與工具列常駐可視、新增浮動「↑ 頂端」按鈕、移除目錄／筆記按鈕多餘快捷鍵括號符號，並加入 3.5 秒自動關閉 Toast 提示。
  - 筆記側欄螢光筆改為語意顏色篩選器並補齊刪除劃線／截圖功能；內文反白選取改為浮動 `HighlightToolbar`。
  - 閱讀閒置計時器（`ReadingIdleTimer`）自動上報至 `/api/reading-sessions` 即時更新閱讀統計。

### Fixed
- 強化上傳檔案驗證：拒絕缺少 `%%EOF`／物件結構的損壞 PDF 與缺少 `META-INF/container.xml` 的無效 EPUB。
- 修正 Inbox / Later / Archive 狀態切換篩選與閱讀進度百分比同步。
- 修正連續捲動模式下進度更新觸發 PDF 重新載入與 `scrollIntoView` 回捲跳頁的回饋迴圈問題，並補上 TDD 單元回歸測試。

## [1.0.0] - 2026-12-09

### Added
- **M5 Obsidian 雙形態匯出與 MVP 正式版**：
  - **`@siftleaf/shared`**：實作零 `eval` Obsidian 模板渲染引擎（YAML 特殊字元轉義、安全 slugify、圖片相對路徑 `assets/<slug>/fig-01.png`、形態 A 整書知識筆記支援章節／語意分組、形態 B `Card.md` 原子卡片渲染）。
  - **`@siftleaf/api`**：新增 `export_templates` 資料表（完整達成 11 張多租戶資料表）、`ExportService`、自訂模板 CRUD（`/api/export-templates`）、`POST /api/books/:id/export`（支援 `.md` 與 `JSZip` `.zip` 雙形態打包並通過解包與 IDOR 整合測試）。
  - **`@siftleaf/web`**：新增 `ObsidianExportModal`（形態 A / B 切換、章節／語意分組即時預覽與匯出觸發）。
  - **專案與部署文件**：新增 `README.md` 與 `docs/06-DEPLOYMENT.md`（Cloudflare Pages + Render + Turso + Cloudflare R2 部署指南）。

## [0.5.0] - 2026-12-09

### Added
- **M4 多色劃線、整書總結與 BYOK AI**：
  - **`@siftleaf/shared`**：新增 Token 估算與長書 Map-Reduce 分塊函式（`chunkTextByTokens`）、BYOK AI 設定與原子卡片草稿 Zod Schemas。
  - **`@siftleaf/api`**：新增 `user_ai_configs` 與 `ai_usage_ledger` 資料表、`AiProviderPort` / `FakeAiProvider` / `QuotaGuardPort`、`AiService`、BYOK AES-256-GCM 遮罩設定（`GET/PUT /api/ai/config`、`/test`）、未設定 Key 時回傳 `422 AI_NOT_CONFIGURED`、SSE 選段即時互動（`/api/ai/assist`）、Map-Reduce 章節／全書摘要（`/api/ai/summarize`）與結構化筆記／原子卡片拆解（`/api/ai/synthesize`）。
  - **`@siftleaf/web`**：新增 `HighlightToolbar`（自訂 5 色語意名稱與 AI 解釋觸發）與 `BookSummaryEditor`（領域與 Markdown 整書總結編輯）。

## [0.4.0] - 2026-12-09

### Added
- **M3 EPUB / PDF 閱讀器與極致專注介面**：
  - **`@siftleaf/shared`**：實作 EPUB `TextQuote` 前後文消歧回退定位、書內跨章節全文搜尋、PDF 歸一化座標換算（`[0..1]`，1440px / 390px 誤差 < 1px）與 PDF 虛擬化視窗計算。
  - **`@siftleaf/api`**：新增 `annotations` 資料表、`AnnotationService`、PNG/JPEG/WebP 圖片 Magic Bytes 驗證、PDF 區域截圖上傳（`POST /api/books/:id/annotations/crop`）、受保護圖片讀取（`GET /api/annotations/:id/image`）、劃線 CRUD 與刪書連動清除截圖。
  - **`@siftleaf/web`**：新增 `ReaderShell`（預設極致專注模式收合左右側欄、EPUB 分頁／連續捲動切換、TOC 與全文搜尋、快捷鍵速查表）與 `useReaderShortcuts`（`[` / `]` / `F` / `S` / `?`，輸入框焦點時自動停用）。

## [0.3.0] - 2026-12-09

### Added
- **M2 書庫管理、串流與閱讀統計**：
  - **`@siftleaf/shared`**：新增書籍／進度／統計 Zod Schemas 與 `ReadingIdleTimer`（頁籤隱藏與閒置 > 2 分鐘自動暫停計時）。
  - **`@siftleaf/api`**：實作 `StoragePort` + `InMemoryStorage`、Magic Bytes 與 100MB 檔案驗證、HTTP Range Request（`206 Partial Content` / `416`）、`books` / `tags` / `book_tags` / `reading_sessions` 資料表、`BookService`、`StatsService` 與完整多租戶 IDOR 測試。
  - **`@siftleaf/web`**：新增 `LibraryView`（Inbox / Later / Archive 流轉與搜尋）與 `StatsDashboard`（今日／本週／本月／累計時長與完讀統計）。

## [0.2.0] - 2026-12-09

### Added
- **M1 認證、多租戶與個人偏好**：
  - **`@siftleaf/shared`**：新增 `UserSchema`、`UserPreferencesSchema`、`UpdatePreferencesInputSchema`（`.strict()`）與 5 色語意螢光筆唯一性驗證。
  - **`@siftleaf/api`**：實作 AES-256-GCM BYOK 加密／遮罩、PKCE S256 工具、Drizzle `users` / `sessions` / `user_preferences` 資料表、`AuthService`、`PreferencesService`、`GET /api/auth/google` + `/callback` + `/me` + `POST /api/auth/logout`、`GET/PATCH /api/preferences` 與跨租戶 IDOR 隔離測試。
  - **`@siftleaf/web`**：新增 `LoginView`（Google OAuth 登入）與 `PreferencesPanel`（3 主題、4 色強調色、字體、5 色語意螢光筆自訂名稱與排序）。

## [0.1.0] - 2026-12-09

### Added
- **M0 Monorepo 腳手架與工具鏈**：建立 `pnpm` Workspaces（`packages/shared`、`apps/api`、`apps/web`）、TypeScript Strict Mode、ESLint + Prettier、`.env.example` 與 Git Hooks（`simple-git-hooks` + `lint-staged` + Conventional Commits 檢查）。
- **`@siftleaf/shared` 基礎模組**：建立 Light / Dark / Sepia 主題、4 色 Accent、5 色語意螢光筆常數與通用 Zod Schemas，達成 100% 單元測試覆蓋率。
- **`@siftleaf/api` 後端基礎**：建立 Fastify + Drizzle ORM（`@libsql/client` SQLite `:memory:`）應用架構與 `GET /api/health` 整合測試。
- **`@siftleaf/web` 設計系統基礎**：建立 React 19 + Vite + Tailwind CSS v4 專案，匯入完整 CSS Token Variables（三套主題、4 色強調色、5 色語意螢光筆）、主題切換 Context 與 Siftleaf Folded Leaf SVG Logo，並通過元件測試。
- **AI Agent 開發規範**：建立專案根目錄 `AGENTS.md` 與 `.agents/skills/`（`tdd-feature`、`milestone-release`）。

## [0.0.1] - 2026-12-08

### Added
- **PRD（`docs/01-PRD.md`）**：完成產品定位（Siftleaf）、痛點對齊、MVP vs Phase 2 範圍界定、`FR-01`–`FR-09` 功能規格與可測試驗收標準。
- **設計規格與 Figma 設計系統（`docs/02-DESIGN-SPEC.md`）**：完成 Light / Dark / Sepia 三套閱讀主題、4 色可切換主強調色、5 色語意螢光筆、核心元件庫、Desktop（1440px）與 Mobile RWD（390px）高保真設計稿、可點擊互動原型，並定案品牌 Logo（方向 A：交疊書頁 S / Folded Leaf）。
- **系統架構與技術設計（`docs/03-ARCHITECTURE.md`）**：定案 TypeScript + React + Node.js（Fastify）+ SQLite（Turso / Drizzle ORM）架構，鎖定輕量雲端託管組合（Cloudflare Pages + Render + Turso + Cloudflare R2）、11 張多租戶資料表與完整 REST API 契約。
- **測試策略與 TDD 規範（`docs/04-TEST-PLAN.md`）**：訂定嚴格 Red → Green → Refactor 開發鐵律、4 層測試金字塔、覆蓋率門檻、需求可追蹤矩陣與 M0–M5 開發里程碑。
- **Git 版本控制與發版規範（`docs/05-GIT-WORKFLOW.md`）**：訂定 GitHub Flow 分支策略、Conventional Commits、SemVer 發版流程、Git Hooks 品質閘道與 `.gitignore` 機密防護。
