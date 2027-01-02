# Siftleaf — 測試策略與 TDD 開發規範（Test Plan）

| 項目 | 內容 |
|---|---|
| **產品名稱** | **Siftleaf** |
| **文件版本** | v1.5 |
| **開發紀律** | 嚴格 **TDD（Red → Green → Refactor）** |
| **測試工具鏈** | Vitest + React Testing Library + Fastify `inject()` + SQLite `:memory:` + Playwright |

---

## 1. TDD 開發鐵律（Non-Negotiable Rules）

進入開發階段後，所有功能模組皆必須嚴格遵守以下 TDD 循環：

1. **Red（先寫失敗測試）**：在撰寫任何業務程式碼前，先依據 [01-PRD.md](./01-PRD.md) 的驗收標準（AC）與 [03-ARCHITECTURE.md](./03-ARCHITECTURE.md) 的契約，寫出可執行的自動化測試並確認其**因功能尚未實作而失敗**。
2. **Green（最小實作通過）**：只撰寫「剛好讓當前測試通過」的最簡程式碼，不提前過度設計。
3. **Refactor（綠燈重構）**：在所有測試皆為綠燈的保護下，消除重複、優化命名與模組邊界，並再次執行全套測試確認無回歸（Regression）。
4. **外部依賴 100% 隔離**：測試過程嚴禁呼叫真實外部網路服務（Google OAuth、OpenAI/Gemini/Claude API、Cloudflare R2、Turso 雲端），一律透過 `Ports` 注入 `InMemoryStorage`、`FakeAiProvider`、`FakeOAuthVerifier` 與 SQLite `:memory:`。
5. **禁止跳過與假綠燈**：禁止在未經討論下使用 `.skip` 略過失敗測試，或僅用過度寬鬆斷言（如 `expect(res).toBeDefined()`）敷衍核心邏輯。

---

## 2. 測試金字塔與工具分層

| 測試層級 | 佔比目標 | 工具與環境 | 測試範圍與重點 |
|---|---|---|---|
| **Unit Tests（單元測試）** | ~65% | **Vitest**（純 Node.js，毫秒級） | `packages/shared`（Obsidian 模板渲染、YAML 轉義、slugify、相對路徑、Zod 驗證、PDF 歸一化座標換算、EPUB TextQuote 匹配）、AES-256-GCM 加密／遮罩、閱讀閒置時間計算、AI Map-Reduce 分塊策略。 |
| **Integration Tests（整合測試）** | ~25% | **Vitest + `fastify.inject()` + Drizzle SQLite `:memory:`** | 完整 HTTP API 契約、Google OAuth Session Cookie、**多租戶 `user_id` 越權防護（IDOR）**、檔案 Magic Bytes 與 100MB 上限驗證、HTTP Range Request 串流、SSE Streaming 回應格式、Obsidian `.zip` 壓縮檔內容結構解包驗證。 |
| **UI Component Tests（前端元件測試）** | ~7% | **Vitest + React Testing Library + jsdom** | Design System 主題（Light/Dark/Sepia）與 4 色 Accent 切換、桌面快捷鍵（含輸入框焦點時停用防衝突）、`HighlightToolbar` 互動、`ObsidianExportModal` 雙形態切換與即時預覽。 |
| **E2E Tests（端對端測試）** | ~3% | **Playwright**（Desktop `1440×900` + Mobile `390×844`） | 關鍵使用者旅程（登入 → 上傳 EPUB/PDF → 極致專注閱讀與展開側欄 → 劃線／PDF 截圖 → AI 輔助 → Obsidian 匯出下載）；透過 `e2e/clean-tmp.mjs` 與獨立 `e2e-tmp.db` / `e2e-tmp-storage/` 執行隔離測試，確保不污染開發者本地書庫。 |

---

## 3. 覆蓋率門檻與品質閘道（Quality Gates）

每個 Milestone 完成前必須全部通過以下指令，缺一不可：
- `pnpm typecheck`（TypeScript Strict Mode 零錯誤）
- `pnpm lint`（ESLint + Prettier 零錯誤）
- `pnpm test`（所有 Unit / Integration / Component 測試全綠）
- `pnpm test:coverage`（達成以下覆蓋率門檻）

| 模組範圍 | 最低行覆蓋率（Lines） | 最低分支覆蓋率（Branches） |
|---|---|---|
| `packages/shared`（Obsidian 模板引擎、Schema、工具函式） | **≥ 95%** | **≥ 90%** |
| `apps/api/src/domain` & `services`（認證、加密、權限隔離、匯出、AI Guard） | **≥ 90%** | **≥ 85%** |
| `apps/api` 整體（含 Routes） | **≥ 85%** | **≥ 80%** |
| `apps/web`（核心互動元件與 Hooks） | **≥ 80%** | **≥ 75%** |

---

## 4. 需求可追蹤性矩陣（PRD → TDD 測試案例）

| PRD 編號 | 測試層級 | 關鍵測試案例（涵蓋正常流與邊界／異常流） |
|---|---|---|
| **FR-01 認證與安全** | Unit + Integration | • 未登入請求受保護端點一律回傳 `401`<br>• Google OAuth PKCE `state` 不符拒絕登入<br>• **跨租戶隔離**：User B 嘗試 `GET/PATCH/DELETE` User A 的書籍、檔案、劃線、截圖與模板一律回傳 `404/403`<br>• BYOK Key 加密後解密還原一致；錯誤 `auth_tag` 解密拋錯；`GET /api/ai/config` 僅回傳遮罩字串絕不含明文 |
| **FR-02 書庫管理** | Integration + Unit + Component + E2E | • 合法 EPUB / PDF 上傳成功並寫入 `Inbox`<br>• 副檔名偽造（Magic Bytes 不符）或單檔 > 100MB 回傳 `400 / 413`<br>• `Inbox ↔ Later ↔ Archive` 狀態流轉、星號標記（`is_starred` 置頂與篩選）、多標籤篩選與手動「標記已讀完／重設進度」正確<br>• 刪除書籍時同步刪除 `StoragePort` 中的原檔與所有截圖<br>• **批量上傳佇列**：驗證前端預檢（格式 / 100MB / 佇列去重）、既有書庫重複書籍阻擋、XHR `upload.onprogress` 百分比回報、並發上限 `CONCURRENCY = 2`、批次完成保留摘要彈窗、書庫頁拖放觸發、部分失敗重試流程，以及 `e2e/batch-upload.spec.ts` 真實瀏覽器多書上傳與開書驗證 |
| **FR-03 進度與統計** | Unit + Integration | • `PUT /api/books/:id/progress` 儲存 CFI／頁碼並限制百分比在 `0..100`（支援 `100%` 手動完讀與 `""` 重設進度清除 `lastLocation`）<br>• 閱讀計時器單元測試：頁籤隱藏或閒置 > 2 分鐘自動暫停不重複計時<br>• `GET /api/stats` 正確彙總今日／本週／本月／累計時長與完讀數 |
| **FR-04 EPUB 引擎** | Unit + Component | • CFI 失效時以 `text_prefix + text_quote + text_suffix` 精準回退定位<br>• 分頁／連續捲動模式切換保持進度位置；分頁模式切章重設捲軸至頂端<br>• 書內全文搜尋回傳正確章節與前後文摘要<br>• 跨章節註腳索引、上標縮小字體、註腳彈窗跳轉連結與章末注釋縮小樣式 |
| **FR-05 PDF 引擎與截圖** | Unit + Integration | • `GET /api/books/:id/file` 正確回應 `206 Partial Content` 與 `Content-Range`<br>• 歸一化截圖座標 `[0..1]` 在不同縮放倍率（1440px vs 390px）換算誤差 < 1px<br>• `POST /api/books/:id/annotations/crop` 拒絕非圖片檔並正確綁定 `image_storage_key` |
| **FR-06 專注模式與快捷鍵** | Component | • 閱讀器預設左右側欄皆為收合狀態（`focusMode = true`）<br>• 按 `[` / `]` / `F` / `S` / `?` 觸發對應動作，且 `↑`/`↓`/`PageUp`/`PageDown`/`Space` 支援閱讀區上下捲動；當焦點在 `<input>` 或 `<textarea>` 時所有單鍵快捷鍵自動停用<br>• `system` 主題模式即時跟隨 `prefers-color-scheme` 切換 |
| **FR-07 劃線與整書總結** | Integration + Component | • 自訂 5 色語意名稱更新後，側欄與匯出結果即時套用新名稱<br>• 劃線新增／改色／編輯心得／刪除與整書總結保存皆持久同步 |
| **FR-08 AI 輔助（BYOK）** | Unit + Integration | • 未設定 Key 時呼叫 AI 回傳明確 `422 AI_NOT_CONFIGURED`，非 AI 功能不受影響<br>• SSE 串流端點正確推送 `data:` chunks 與結束訊號 `[DONE]`<br>• 長書 Map-Reduce 分塊函式在超出 Token 上限時正確切分並彙總，且寫入 `ai_usage_ledger` |
| **FR-09 Obsidian 匯出** | Unit + Integration | • 模板變數插值正確轉義 YAML 特殊字元（如書名含冒號 `:` 或引號 `"`）<br>• 依「章節順序」與「螢光筆語意分組」輸出結構皆符合預期<br>• 形態 A（含截圖）產出 `.zip`，解壓後驗證內含 `書名.md` 與 `assets/<slug>/fig-01.png` 且相對路徑一致<br>• 形態 B 產出多份符合 `Card.md`（`## 核心觀點`、`## 延伸連結`、`## 來源`）的 `.md` 檔於 `.zip` 中 |
| **Health（Render）** | Integration | • `GET /api/health` 無需登入即回傳 `200 { status: "ok" }` |
| **FR-10 網頁文章匯入** | Unit + Integration | • SSRF 防護拒絕 `127.0.0.1`、`10.0.0.0/8`、`169.254.169.254` 與 `file://` 等危險網址<br>• `FakeHtmlFetcher` 注入測試 Readability 清洗結果與 `.md`/`.txt` 上傳寫入 `Inbox` |
| **FR-11 離線快取與同步** | Unit + Component | • `bookCache`（Fake IndexedDB）命中不重複 fetch 並於超過 LRU 上限時淘汰舊書<br>• 離線變更佇列於恢復連線後依序冪等重放並去重 |
| **FR-12 每日回顧** | Unit + Integration | • SM-2 間隔計算純函式驗證「記住了／延後／封存」排程<br>• `GET /api/review/daily` 與 `POST /api/review/:id` 強制 `user_id` 隔離 |
| **FR-13 行動端（Capacitor）** | Unit + Integration | • `Authorization: Bearer` 雙軌驗證與撤銷後 `401` 防護<br>• `LocalBookStorePort` 契約測試（Web IDB Adapter vs Mobile Filesystem/SQLite Fake Adapter） |

---

## 5. TDD 開發里程碑規劃

| Milestone | 狀態 | 交付目標 | 核心 TDD 驗證標準（Red → Green → Refactor） |
|---|---|---|---|
| **M0：專案腳手架與設計系統基礎** | ✅ 已完成 (`v0.1.0`) | Monorepo（`pnpm`）、TypeScript Strict、Vitest、Drizzle SQLite、Fastify、React + Tailwind v4（Light/Dark/Sepia 與 4 色 Accent CSS Tokens） | `pnpm typecheck && pnpm test` 綠燈；`GET /api/health` 整合測試通過 |
| **M1：認證、多租戶與個人偏好** | ✅ 已完成 (`v0.2.0`) | Google OAuth 2.0 + Session、Tenant Guard、外觀主題／4 色強調色／5 色語意螢光筆設定 | 跨租戶越權防護測試全綠；外觀與螢光筆設定持久化測試通過 |
| **M2：書庫管理、串流與閱讀統計** | ✅ 已完成 (`v0.3.0`) | EPUB/PDF 上傳驗證、Inbox/Later/Archive、分類與標籤、HTTP Range 串流、進度與閱讀時長統計 | 100MB/Magic Bytes 驗證、`206 Partial Content` 串流與統計彙總測試全綠 |
| **M3：EPUB / PDF 閱讀器與極致專注介面** | ✅ 已完成 (`v0.4.0`) | 預設極致專注外殼、EPUB（分頁/捲動/TOC/全文搜尋）、PDF.js 渲染＋框選區域截圖、桌面鍵盤快捷鍵 | 錨點回退、座標歸一化、快捷鍵輸入框防衝突與截圖上傳測試全綠 |
| **M4：多色劃線、整書總結與 BYOK AI** | ✅ 已完成 (`v0.5.0`) | 浮動工具列、側欄筆記管理、整書總結、AES-256-GCM BYOK 設定、SSE 選段即時互動、章節/全書 Map-Reduce 摘要、劃線整合結構化筆記 | 加密/遮罩、SSE 串流、Map-Reduce 與用量紀錄測試全綠 |
| **M5：Obsidian 雙形態匯出、工作台與雲端轉接器** | ✅ 已完成 (`v1.0.0`–`v1.2.0`) | 自訂模板引擎、形態 A/B `.md`/`.zip`、本地工作台＋OCR Text View、Playwright E2E、Cloudflare R2 與真實 BYOK AI Provider | `.zip` 解包結構、R2/BYOK 測試與 Playwright E2E 全綠 |
| **M6：介面互動與閱讀外觀打磨（Phase A）** | ✅ 已完成 | 閱讀器內「Aa 外觀即時調整」（主題／字體／字級／行距）＋進度條、所有彈窗 `Esc`／遮罩關閉、書籍／筆記刪除二次確認、拖曳上傳與上傳後立即閱讀、Obsidian 置中大彈窗＋一鍵複製＋書名 slug 檔名、書庫進度條／格式 Badge／排序／全部檢視、設定頁中文語意與色票、`BookSummaryEditor` 切書同步修正 | • `AppearanceProvider` 驗證 `--reader-font-size` / `--reader-line-height` 即時更新<br>• `ReaderShell` 驗證 Aa 選單、`Esc` 關閉速查表與進度條渲染<br>• `LibraryView` 驗證「全部」篩選、排序、格式 Badge、進度條與刪除二次確認<br>• `UploadBookModal` 驗證 Drag & Drop 與 `Esc` 關閉<br>• `ObsidianExportModal` 驗證一鍵複製 Markdown 與 `Esc` 關閉<br>• `BookSummaryEditor` 驗證切換書籍 props 時同步表單內容 |
| **M7：核心閱讀排版與筆記閉環（Phase B）** | ✅ 已完成 | EPUB 語意排版結構保留（`blocks` 安全渲染）、原版 PDF 透明文字層選字觸發浮動 `HighlightToolbar`、PDF 符合寬度縮放與頁碼輸入跳轉、右側筆記卡片就地編輯心得／換色／點擊跳轉原文（真實 `chapter:<id>` / `page:<N>` 位置）、Mobile RWD 覆蓋式抽屜側欄 | • `epubParser` 驗證標題／段落／引言／清單語意區塊解析且不含原始未清洗 HTML<br>• `PdfReaderCanvas` 驗證文字層選字回調、頁碼輸入跳轉與 Fit Width 計算<br>• `ReaderShell` 與 `App` 驗證筆記就地編輯呼叫 `PATCH /api/annotations/:id`、換色與點擊筆記跳轉對應章節／頁碼<br>• 行動版側欄抽屜與遮罩收合通過元件測試 |
| **M8：BYOK AI 真串流與完整整合（Phase C）** | ✅ 已完成 (`v1.3.0`) | 後端真串流 SSE + 前端 `ReadableStream` 逐段解析、浮動工具列新增「翻譯」與「自訂提問」、AI 回覆一鍵存入筆記、右側欄「本章摘要／全書摘要／AI 原子卡片拆解」串接並直送 `ObsidianExportModal`、設定頁多 Provider（OpenAI / Gemini / Claude / OpenAI-Compatible）＋ Base URL ＋「測試連線」 | • `sse.ts` 驗證跨 chunk 拆分與 `[DONE]` 邊界解析<br>• `apps/api` 整合測試驗證真串流 SSE 與 `/api/ai/config/test`、`/api/ai/summarize`、`/api/ai/synthesize`<br>• `HighlightToolbar` 驗證解釋／翻譯／自訂提問觸發<br>• 設定頁 BYOK 表單驗證 Provider 切換、`baseUrl` 顯示條件與測試連線回饋<br>• `App` 整合元件測試驗證 AI 原子卡片結果正確傳入 Obsidian 匯出（無寫死假資料） |
| **M9：架構體質、URL 路由與大檔 PDF 虛擬化** | ✅ 已完成 | 導入輕量 URL 路由（`/library`、`/read/:bookId`、`/notes`、`/stats`、`/settings`）支援重整保留位置與上一頁導覽、`App.tsx` 狀態拆分為專責 Hooks（`useBooks`／`useAnnotations`／`useAiAssistant`）、`PdfReaderCanvas` 導入 `IntersectionObserver` + `getVirtualizedPageWindow()` 真虛擬化卸載離屏 Canvas、Render 冷啟動逾 2 秒友善喚醒提示、GitHub Actions CI 工作流（`.github/workflows/ci.yml`） | • 路由單元／元件測試驗證 URL 同步、重整還原 `/read/:bookId` 與 `popstate` 上一頁切換<br>• `PdfReaderCanvas` 虛擬化測試驗證長頁數 PDF 僅掛載可視視窗內 Canvas，離屏頁保留佔位不渲染<br>• 冷啟動計時測試驗證載入超過門檻顯示喚醒提示<br>• CI YAML 覆蓋 `typecheck`、`lint`、`test:coverage`、`build` 且全套件測試與 E2E 全綠 |
| **M10：Obsidian 自訂模板、書庫標籤與 AI 用量閉環** | ✅ 已完成 | 設定頁 Obsidian 自訂模板 CRUD（串接 `/api/export-templates`）＋匯出彈窗切換模板、形態 B 原子卡片匯出前逐張微調與勾選排除、書庫書目編輯（書名／作者／領域／多標籤）與依標籤／格式篩選、設定頁常用領域（Area）／標籤（Tag）管理與上傳／編輯一鍵套用、新增 `GET /api/stats/ai-usage` 並於統計頁呈現 BYOK Token 用量摘要 | • `apps/api` 整合測試驗證 `GET /api/stats/ai-usage` 彙總正確性、`presetAreas`/`presetTags` 持久化與多租戶 IDOR 隔離<br>• 設定頁模板管理、`TaxonomySettingsPanel` 與 `ObsidianExportModal` 測試驗證模板切換、常用分類管理、卡片編輯與排除勾選<br>• `LibraryView` 與 `UploadBookModal` 測試驗證編輯書目／標籤、快捷套用與依標籤／格式篩選<br>• `StatsDashboard` 測試驗證 Token 用量卡片渲染 |
| **M11：進階 EPUB 排版與跨書全域筆記庫** | ✅ 已完成 (`v1.4.0`) | `epubParser` 擴充行內格式（`strong`／`em`／`code`）與書內插圖安全還原（Blob URL 生命週期自動釋放）、閱讀畫布點擊既有劃線 `<mark>` 彈出快速改色／寫心得／刪除浮層、後端 `GET /api/annotations?q=&color=` 跨書搜尋 API 與前端 `/notes` 全域筆記庫（點擊直接開書跳轉對應章節或 PDF 頁碼） | • `epubParser` 單元測試驗證行內格式 `runs`、ZIP 圖片擷取與 XSS 過濾<br>• `ReaderShell` 測試驗證點擊既有 `<mark>` 彈出快速編輯浮層並觸發更新／刪除<br>• `apps/api` 整合測試驗證 `GET /api/annotations?q=&color=` 跨書查詢與多租戶隔離<br>• 全域筆記庫元件與 E2E 測試驗證搜尋、語意篩選與點擊跨書跳轉 |
| **M12：深度書籍閱讀體驗打磨** | ✅ 已完成 (`v1.5.0`) | 上傳自動擷取封面（`cover_key`）與 Metadata、書庫清單／書架封面檢視切換、劃線寫入 `text_prefix`/`text_suffix` 並支援跨行內樣式精準高亮與精準筆記跳轉、EPUB `<table>` 表格與註腳浮動彈窗、本章預估剩餘時間與底部 HUD、擴充「Aa 外觀設定」（`14–28px`、`1.4–2.2`、強調色、欄寬、段距、對齊、字距）、IndexedDB 書籍快取（LRU） | • `packages/shared` 跨 `runs` 區間高亮投影單元測試<br>• `epubParser` 驗證封面、`<table>` 與註腳彈窗資料<br>• `apps/api` 驗證 `GET /api/books/:id/cover` 跨租戶 IDOR（404）與刪書清理<br>• `bookCache` Fake IDB 驗證快取命中與 LRU 淘汰 |
| **M12.5：批量上傳、閱讀體驗打磨與架構重構** | ✅ 已完成 (`v1.6.0`) | 多檔批量上傳＋即時百分比進度條＋重複阻擋、預設鼠尾草綠與 `system` 主題、星號標記＋精簡三控書庫卡片（清單／書架一致）＋獨立完讀／重設進度、跨章節 EPUB 註腳、鍵盤上下捲動、`ReaderShell` 子元件拆分與 4 支核心 Hook 測試補強 | • `e2e/batch-upload.spec.ts` 與擴充版 `e2e/mvp-journey.spec.ts`（Desktop + Mobile 8/8）<br>• `useAnnotations` / `useAiAssistant` / `useBooks` / `bookCache` 單元測試（Web 覆蓋率 91.87%）<br>• 173/173 單元整合測試、typecheck、lint 全綠 |
| **M13：全通路內容攝取與 Power-User 工作流** | 🗓️ 規劃中 (`v1.7.0`) | URL 網頁文章匯入（Readability + SSRF 防護 + Bookmarklet）與 `.md`/`.txt` 上傳、全域 `Cmd/Ctrl + K` 指令面板與書庫鍵盤流、自訂 AI Prompt 模板與章節＋劃線多輪對話、PWA 離線閱讀與離線同步佇列 | • SSRF 網址驗證與 `FakeHtmlFetcher` 整合測試<br>• AI Prompt CRUD 多租戶隔離測試<br>• Command Palette 鍵盤防衝突與離線佇列重放測試 |
| **M14：知識內化與 Obsidian 生態護城河** | 🗓️ 規劃中 (`v1.8.0`) | PAT 權杖管理與 `GET /api/sync/obsidian` 增量同步、`packages/obsidian-plugin` 背景同步（保留手動區塊）、Daily Review（`/review`＋SM-2 間隔重複）、TTS 語音朗讀（Web Speech API / BYOK TTS） | • SM-2 排程與 Obsidian 增量區塊合併純函式單元測試<br>• PAT 雜湊驗證、撤銷 `401` 與跨租戶同步隔離測試<br>• Daily Review 與 TTS 控制列元件測試 |
| **M15：行動端 App（方案 A：Capacitor）** | 🗓️ 規劃中 (`v2.0.0`) | • **M15.1**：`apps/mobile` Capacitor 殼層、Bearer Auth＋Deep Link Google OAuth（Keychain/Keystore）、Safe Area 與 Status Bar 聯動<br>• **M15.2**：`LocalBookStorePort` 接通原生 Filesystem + SQLite 離線書庫與 Last-Write-Wins 雙向同步<br>• **M15.3**：iOS Share Extension / Android Intent Filter（URL/EPUB/PDF 匯入）、滑動翻頁與背景鎖屏 TTS<br>• **M15.4**：Android AAB/APK 與 iOS TestFlight 建置發布 | • Bearer Token 跨租戶與撤銷整合測試<br>• `LocalBookStorePort` 雙實作契約與衝突解決單元測試<br>• Share Sheet payload 解析與行動端手勢元件測試<br>• Android APK / iOS TestFlight 實機冒煙驗證 |

---

## 6. 評審檢查清單（Test Plan Sign-off Checklist）

- [x] TDD 開發鐵律（Red → Green → Refactor、外部依賴全隔離）與覆蓋率門檻已確認。
- [x] `FR-01` 至 `FR-09` 的測試案例對照與 6 個開發里程碑（M0–M5）順序已確認。
- [x] 全套 5 份核心文件（PRD、Design Spec + Figma、SAD、Test Plan、Git Workflow）已全面審核簽核完成。
