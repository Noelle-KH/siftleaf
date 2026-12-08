# Siftleaf — 測試策略與 TDD 開發規範（Test Plan）

| 項目 | 內容 |
|---|---|
| **產品名稱** | **Siftleaf** |
| **文件版本** | v1.0（Draft — 待評審） |
| **開發紀律** | 嚴格 **TDD（Red → Green → Refactor）** |
| **測試工具鏈** | Vitest + React Testing Library + Fastify `inject()` + SQLite `:memory:` + Playwright |

---

## 1. TDD 開發鐵律（Non-Negotiable Rules）

進入開發階段後，所有功能模組皆必須嚴格遵守以下 TDD 循環：

1. **Red（先寫失敗測試）**：在撰寫任何業務程式碼前，先依據 [01-PRD.md](file:///c:/Document/Program/Reader/docs/01-PRD.md) 的驗收標準（AC）與 [03-ARCHITECTURE.md](file:///c:/Document/Program/Reader/docs/03-ARCHITECTURE.md) 的契約，寫出可執行的自動化測試並確認其**因功能尚未實作而失敗**。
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
| **E2E Tests（端對端測試）** | ~3% | **Playwright**（Desktop `1440×900` + Mobile `390×844`） | 關鍵使用者旅程（登入 → 上傳 EPUB/PDF → 極致專注閱讀與展開側欄 → 劃線／PDF 截圖 → AI 輔助 → Obsidian 匯出下載）。 |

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
| **FR-02 書庫管理** | Integration | • 合法 EPUB / PDF 上傳成功並寫入 `Inbox`<br>• 副檔名偽造（Magic Bytes 不符）或單檔 > 100MB 回傳 `400 / 413`<br>• `Inbox ↔ Later ↔ Archive` 狀態流轉與多標籤篩選正確<br>• 刪除書籍時同步刪除 `StoragePort` 中的原檔與所有截圖 |
| **FR-03 進度與統計** | Unit + Integration | • `PUT /api/books/:id/progress` 儲存 CFI／頁碼並限制百分比在 `0..100`<br>• 閱讀計時器單元測試：頁籤隱藏或閒置 > 2 分鐘自動暫停不重複計時<br>• `GET /api/stats` 正確彙總今日／本週／本月／累計時長與完讀數 |
| **FR-04 EPUB 引擎** | Unit + Component | • CFI 失效時以 `text_prefix + text_quote + text_suffix` 精準回退定位<br>• 分頁／連續捲動模式切換保持進度位置<br>• 書內全文搜尋回傳正確章節與前後文摘要 |
| **FR-05 PDF 引擎與截圖** | Unit + Integration | • `GET /api/books/:id/file` 正確回應 `206 Partial Content` 與 `Content-Range`<br>• 歸一化截圖座標 `[0..1]` 在不同縮放倍率（1440px vs 390px）換算誤差 < 1px<br>• `POST /api/books/:id/annotations/crop` 拒絕非圖片檔並正確綁定 `image_storage_key` |
| **FR-06 專注模式與快捷鍵** | Component | • 閱讀器預設左右側欄皆為收合狀態（`focusMode = true`）<br>• 按 `[` / `]` / `F` / `S` / `?` 觸發對應動作；當焦點在 `<input>` 或 `<textarea>` 時所有單鍵快捷鍵自動停用 |
| **FR-07 劃線與整書總結** | Integration + Component | • 自訂 5 色語意名稱更新後，側欄與匯出結果即時套用新名稱<br>• 劃線新增／改色／編輯心得／刪除與整書總結保存皆持久同步 |
| **FR-08 AI 輔助（BYOK）** | Unit + Integration | • 未設定 Key 時呼叫 AI 回傳明確 `422 AI_NOT_CONFIGURED`，非 AI 功能不受影響<br>• SSE 串流端點正確推送 `data:` chunks 與結束訊號 `[DONE]`<br>• 長書 Map-Reduce 分塊函式在超出 Token 上限時正確切分並彙總，且寫入 `ai_usage_ledger` |
| **FR-09 Obsidian 匯出** | Unit + Integration | • 模板變數插值正確轉義 YAML 特殊字元（如書名含冒號 `:` 或引號 `"`）<br>• 依「章節順序」與「螢光筆語意分組」輸出結構皆符合預期<br>• 形態 A（含截圖）產出 `.zip`，解壓後驗證內含 `書名.md` 與 `assets/<slug>/fig-01.png` 且相對路徑一致<br>• 形態 B 產出多份符合 `Card.md`（`## 核心觀點`、`## 延伸連結`、`## 來源`）的 `.md` 檔於 `.zip` 中 |
| **Health（Render）** | Integration | • `GET /api/health` 無需登入即回傳 `200 { status: "ok" }` |

---

## 5. TDD 開發里程碑規劃（文件全面簽核後執行）

| Milestone | 交付目標 | 核心 TDD 驗證標準 |
|---|---|---|
| **M0：專案腳手架與設計系統基礎** | Monorepo（`pnpm`）、TypeScript Strict、Vitest、Drizzle SQLite、Fastify、React + Tailwind v4（完整匯入 Light/Dark/Sepia 與 4 色 Accent CSS Tokens） | `pnpm typecheck && pnpm test` 綠燈；`GET /api/health` 整合測試通過 |
| **M1：認證、多租戶與個人偏好** | Google OAuth 2.0 + Session、Tenant Guard、外觀主題／4 色強調色／5 色語意螢光筆設定 | 跨租戶越權防護測試全綠；外觀與螢光筆設定持久化測試通過 |
| **M2：書庫管理、串流與閱讀統計** | EPUB/PDF 上傳驗證、Inbox/Later/Archive、分類與標籤、HTTP Range 串流、進度與閱讀時長統計 | 100MB/Magic Bytes 驗證、`206 Partial Content` 串流與統計彙總測試全綠 |
| **M3：EPUB / PDF 閱讀器與極致專注介面** | 預設極致專注外殼、`foliate-js` EPUB（分頁/捲動/TOC/全文搜尋）、PDF.js 虛擬化渲染＋框選區域截圖、桌面鍵盤快捷鍵與 Mobile RWD Bottom Sheet | 錨點回退、座標歸一化、快捷鍵輸入框防衝突與截圖上傳測試全綠 |
| **M4：多色劃線、整書總結與 BYOK AI** | 浮動工具列、側欄筆記管理、整書總結、AES-256-GCM BYOK 設定、SSE 選段即時互動、章節/全書 Map-Reduce 摘要、劃線整合結構化筆記 | 加密/遮罩、SSE 串流、Map-Reduce 與用量紀錄測試全綠 |
| **M5：Obsidian 雙形態匯出、E2E 與部署** | 自訂模板引擎、形態 A 整書 `.md`/`.zip`、形態 B AI 原子卡片拆解 `.zip`、Playwright E2E（Desktop + Mobile）、Cloudflare Pages + Render + Turso + R2 部署文件與驗證 | `.zip` 解包結構驗證全綠、覆蓋率達標、Playwright E2E 全綠 |

---

## 6. 評審檢查清單（Test Plan Sign-off Checklist）

- [x] TDD 開發鐵律（Red → Green → Refactor、外部依賴全隔離）與覆蓋率門檻已確認。
- [x] `FR-01` 至 `FR-09` 的測試案例對照與 6 個開發里程碑（M0–M5）順序已確認。
- [x] 全套 5 份核心文件（PRD、Design Spec + Figma、SAD、Test Plan、Git Workflow）已全面審核簽核完成。
