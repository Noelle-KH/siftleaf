# Siftleaf

**極致專注的 EPUB / PDF 閱讀器，串連 BYOK AI 輔助與可客製化 Obsidian 知識匯出。**  
Distraction-free EPUB / PDF reader with BYOK AI assistance and customizable Obsidian export.

## 核心功能

- **極致專注閱讀體驗（Focus Mode）**：開書預設收合左右側欄，閱讀器頂部提供 **Aa 即時外觀設定**（跟隨系統／淺色／深色／暖紙主題、無襯線／明體字體、字級 `14–28px`、行距 `1.4–2.2`、欄寬／段距／對齊／字距與重設排版）、**4 色可切換主強調色（預設鼠尾草綠）**、未登入時登入頁與 `system` 模式自動跟隨系統深淺色、2px 閱讀進度條、預設 **分頁／連續捲動** 模式、鍵盤上下捲動（`↑`/`↓`/`PageUp`/`PageDown`/`Space`），以及所有彈窗 `Esc`／遮罩關閉。
- **真實 EPUB 與 PDF 閱讀器**：
  - EPUB 章節解析（`jszip`）保留語意排版結構（標題／段落／引言／清單、表格 `<table>` 與行內 `strong`/`em`/`code`）、跨章節註腳彈窗與「前往注釋處」跳轉連結、安全還原書內插圖（Blob URL 自動釋放）、跨章節全文搜尋、全書字數加權閱讀進度與預計閱讀時間、IndexedDB 本地快取與進度自動還原。
  - PDF 真實渲染（`pdfjs-dist`）、`IntersectionObserver` 虛擬化視窗（長篇大檔零 OOM）、零閃現進度定位、頁碼直接跳轉與符合寬度縮放、動態目錄（Outline／頁碼）、透明文字層選字劃線、拖曳區域截圖（`S`）與 AI OCR 辨識。
  - **整份掃描／圖片 PDF 轉文字檢視（OCR Text View）**：自動依座標重組易讀段落，與原版 PDF 進度雙向同步並自動快取還原。
- **5 色語意螢光筆與書庫流轉**：自訂 5 色語意標籤名稱與排序、反白選字浮動劃線工具列、點擊畫布既有 `<mark>` 快速改色／寫心得／刪除浮層、側欄依顏色篩選與就地編輯／跳轉原文、跨書全域筆記庫（`/notes`）、行動版覆蓋式抽屜側欄、極簡主題自適應捲動軸、Inbox / Later / Archive / 全部檢視、格式與標籤篩選、書籍 Metadata／標籤行內編輯、設定頁常用 Area／Tag 快捷庫、星號標記置頂與「★ 僅看星號」篩選、封面自動擷取與清單／書架檢視、排序與視覺進度條、多檔批量上傳（即時百分比進度條、書庫重複書籍阻擋、拖曳上傳與上傳後立即閱讀）、防誤刪二次確認、閒置自動暫停的閱讀時間統計與 BYOK AI Token 用量統計。
- **BYOK AI 輔助（AES-256-GCM 加密）**：設定頁支援 **OpenAI / Gemini / Claude / OpenAI-Compatible（含自訂 Base URL 與一鍵測試連線）**；選字浮動工具列提供即時解釋／翻譯／自訂提問（前後端真 SSE 逐段串流，支援一鍵存入筆記與填入整書總結），並整合本章／全書 Map-Reduce 摘要、圖片 Vision OCR 與 AI 原子卡片拆解直送 Obsidian 匯出；金鑰全程加密儲存，API 僅回傳遮罩。
- **Obsidian 雙形態匯出**：設定頁支援自訂 Markdown 匯出範本 CRUD；置中預覽大彈窗支援 **形態 A（整書知識筆記，可切換自訂範本與章節／語意分組）** 與 **形態 B（原子卡片 `.zip` 打包，支援匯出前逐張編修與勾選排除）**，含截圖相對路徑 `assets/<slug>/fig-01.png`、**一鍵複製 Markdown** 與書名 slug 檔名下載。
- **雲端零固定月費架構**：支援 **Cloudflare Pages + Render + Turso (libSQL) + Cloudflare R2** 正式環境轉接器。

## Monorepo 架構

```text
.
├── packages/shared   # Zod Schemas、設計系統常數、閱讀計時器、定位／座標工具、Map-Reduce 分塊、Obsidian 模板引擎
├── apps/api          # Fastify + Drizzle ORM（SQLite / Turso）、六角架構 Ports & Adapters、R2 儲存、BYOK AI、Range 串流
├── apps/web          # React 19 + Vite + Tailwind CSS v4、Focus Mode 閱讀器、EPUB/PDF 渲染、Obsidian 匯出預覽
├── e2e               # Playwright 完整使用者旅程 E2E 測試（Desktop 1440×900 & Mobile 390×844）
└── docs              # PRD、設計規格、架構與 API、測試策略、Git 工作流、雲端部署指南
```

## 本地快速啟動

環境需求：Node.js `>= 22`、`pnpm >= 9`。

```bash
pnpm install
cp .env.example .env
pnpm dev
```

啟動後即可開啟：

- 前端工作台：`http://localhost:5173`
- 後端 API：`http://localhost:3001`（健康檢查：`/api/health`）

> 本地開發未設定 Google OAuth / R2 金鑰時，會自動使用本地開發登入、`LocalDiskStorage` 與 `FakeAiProvider`，無需外部帳號即可完整測試所有流程。

## 品質閘道與測試

```bash
pnpm typecheck       # TypeScript Strict 型別檢查
pnpm lint            # ESLint 靜態檢查
pnpm test            # 單元與整合測試（173 tests）
pnpm test:coverage   # 覆蓋率門檻檢查（Shared ≥95%、API ≥85%、Web ≥80%）
pnpm build           # 全專案正式建置
pnpm test:e2e        # Playwright E2E（自動啟動本地前後端，涵蓋 Desktop & Mobile）
```

## 相關文件

- [產品需求文件（PRD）](docs/01-PRD.md)
- [設計規格與 Design Tokens](docs/02-DESIGN-SPEC.md)
- [系統架構、資料表與 REST API](docs/03-ARCHITECTURE.md)
- [測試策略與 TDD 規範](docs/04-TEST-PLAN.md)
- [Git 分支與發版流程](docs/05-GIT-WORKFLOW.md)
- [雲端部署指南（Cloudflare Pages + Render + Turso + R2）](docs/06-DEPLOYMENT.md)
- [版本變更紀錄（CHANGELOG）](CHANGELOG.md)
