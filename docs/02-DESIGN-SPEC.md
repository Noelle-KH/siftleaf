# Siftleaf — 設計規格與設計系統文件（Design Spec & Design System）

| 項目 | 內容 |
|---|---|
| **產品名稱** | **Siftleaf** |
| **文件版本** | v1.4 |
| **視覺定位** | 簡潔高效型（Clean & Efficient — 對標 Readwise Reader / Linear，低干擾中性灰、細邊框、高資訊層次） |
| **目標平台** | Web（Desktop 優先 + Tablet / Mobile RWD） |
| **Figma 設計檔** | [Siftleaf — Design System & UI Prototype](https://www.figma.com/design/FxKyWFC0wvzrq6JUbWaIqm) |

---

## 1. 設計原則與品牌識別（Design Principles & Brand Identity）

### 1.1 品牌 Logo（已定案：方向 A — 交疊書頁 S / Folded Leaf）
- **造型語意**：兩片極簡幾何書頁微錯位交疊，負空間勾勒出俐落 `S` 折線，象徵「翻頁（Leaf）」與「篩選收斂（Sift）」。
- **向量規格**：純向量 SVG（`viewBox="0 0 44 44"`），上葉片 100% 主色、下葉片 55% 主色，支援 `currentColor` 隨 Light / Dark / Sepia 與 4 色強調色自動變色，並於 `16×16` Favicon 維持清晰辨識度。
- **字標（Wordmark）**：`Siftleaf` 採用 `Inter Semi Bold`，字距 `-0.02em`，搭配 24px（側邊欄）或 28px（登入頁）品牌圖示橫向排列。

### 1.2 設計原則

1. **極致專注優先（Focus First）**：開啟書籍預設收起左右側欄，將 100% 注意力留給文字與圖表；所有工具列、筆記欄與 AI 助手皆為「按需呼出、即用即收」。
2. **克制精準（Restrained & Crisp）**：採用極細 1px 邊框、低飽和中性灰階層與高對比文字，避免厚重陰影與多餘裝飾；強調色僅用於主操作、活躍狀態與焦點指示。
3. **輸入到輸出的視覺連貫（Input → Distill → Vault）**：從書庫 `Inbox / Later / Archive`、閱讀中多色語意劃線、到 Obsidian 模板預覽與原子卡片拆解，全程維持一致的視覺語彙與操作心智。
4. **桌機鍵盤高效、手機單手直覺（Keyboard-First Desktop, Thumb-Friendly Mobile）**：桌面端全功能可透過快捷鍵觸發；手機端將側欄轉化為底部抽屜（Bottom Sheet）與精簡懸浮動作列。

---

## 2. 設計系統（Design Tokens）

### 2.1 閱讀與介面主題（Theme Modes：System / Light / Dark / Sepia）

> 支援 `system`（跟隨作業系統 `prefers-color-scheme`，新帳號預設）、`light`、`dark`、`sepia` 共 4 種模式；未登入與 `system` 模式下會即時聯動作業系統深淺色切換。

| Token | Light（未登入時跟隨系統 prefers-color-scheme） | Dark（深色夜間） | Sepia（護眼紙色） | 用途 |
|---|---|---|---|---|
| `bg.canvas` | `#FFFFFF` | `#111214` | `#F6F1E7` | 閱讀畫布／主頁面底色 |
| `bg.surface` | `#F8F9FA` | `#181A1E` | `#EFE8DA` | 側欄、卡片、工具列底色 |
| `bg.elevated` | `#FFFFFF` | `#202328` | `#FAF6EE` | 彈窗、浮動選單、下拉選單 |
| `bg.subtle` | `#F1F3F5` | `#262A30` | `#E6DEC9` | Hover 狀態、Tag 底色、輸入框底色 |
| `border.subtle` | `#E5E7EB` | `#2A2E35` | `#DDD3BE` | 1px 分隔線、卡片外框 |
| `border.strong` | `#D1D5DB` | `#3B414B` | `#C7B99E` | 輸入框邊框、聚焦外框 |
| `text.primary` | `#111827` | `#ECEEF2` | `#2C261E` | 正文、標題 |
| `text.secondary` | `#4B5563` | `#9CA3AF` | `#5C5142` | 副標題、作者、中繼資訊 |
| `text.muted` | `#9CA3AF` | `#6B7280` | `#8C7E6B` | 佔位符、時間戳、次要提示 |

### 2.2 可切換主強調色（Accent Color Modes — 4 組參考方案）

使用者可在系統設定切換介面強調色（Figma 設計系統亦以 Variable Mode 提供即時切換檢視）：

| Accent 方案 | `accent.primary` | `accent.hover` | `accent.subtle`（Light） | `accent.subtle`（Dark） | 適用氛圍 |
|---|---|---|---|---|---|
| **1. 沉穩藍（Slate Blue）** | `#2563EB` | `#1D4ED8` | `#EFF6FF` | `#172554` | 理性、專注、效率工具感 |
| **2. 暖琥珀（Warm Amber）** | `#D97706` | `#B45309` | `#FFFBEB` | `#451A03` | 溫潤、書卷、靈感淬鍊感 |
| **3. 鼠尾草綠（Sage Green，預設）** | `#059669` | `#047857` | `#ECFDF5` | `#064E3B` | 護眼、沉靜、長期閱讀感 |
| **4. 極簡中性（Monochrome）** | `#18181B`（Dark: `#F4F4F5`） | `#27272A`（Dark: `#E4E4E7`） | `#F4F4F5` | `#27272A` | 純粹、無干擾、Linear/Obsidian 風 |

### 2.3 語意色與多色螢光筆（Semantic & Highlight Colors）

**系統狀態色**：
- `status.success`: `#16A34A` / `status.warning`: `#D97706` / `status.danger`: `#DC2626` / `status.info`: `#2563EB`

**預設 5 色語意螢光筆（使用者可自訂名稱與順序）**：

| 顏色 Key | 預設語意名稱 | Light 畫布底色 | Dark 畫布底色 | 標籤／側欄邊條色 |
|---|---|---|---|---|
| `hl.yellow` | 核心觀點 | `rgba(253, 224, 71, 0.38)` | `rgba(234, 179, 8, 0.28)` | `#EAB308` |
| `hl.blue` | 行動清單 | `rgba(147, 197, 253, 0.38)` | `rgba(59, 130, 246, 0.28)` | `#3B82F6` |
| `hl.green` | 金句／案例 | `rgba(134, 239, 172, 0.38)` | `rgba(34, 197, 94, 0.28)` | `#22C55E` |
| `hl.purple` | 疑問／反思 | `rgba(216, 180, 254, 0.38)` | `rgba(168, 85, 247, 0.28)` | `#A855F7` |
| `hl.coral` | 重要警訊 | `rgba(253, 164, 175, 0.38)` | `rgba(244, 63, 94, 0.28)` | `#F43F5E` |

### 2.4 字體系統（Typography）

- **UI 介面字體**：`Inter, "Noto Sans TC", -apple-system, BlinkMacSystemFont, sans-serif`
- **閱讀正文預設**：提供 `Noto Sans TC`（無襯線，預設）與 `Noto Serif TC`（明體／襯線）一鍵切換
- **程式碼／快捷鍵／Markdown 預覽**：`"JetBrains Mono", ui-monospace, monospace`

| 層級 | Size | Line Height | Weight | 用途 |
|---|---|---|---|---|
| `heading.xl` | `24px` | `32px` | 600 | 頁面主標題（書庫、統計、設定） |
| `heading.lg` | `18px` | `26px` | 600 | 書名、彈窗標題、區塊標題 |
| `heading.md` | `15px` | `22px` | 600 | 卡片標題、側欄分頁標題 |
| `body.ui` | `14px` | `20px` | 400 / 500 | 一般介面文字、列表項目 |
| `body.sm` | `13px` | `18px` | 400 / 500 | 側欄筆記、次要說明、標籤 |
| `caption` | `12px` | `16px` | 400 / 500 | 進度百分比、時間、快捷鍵 Badge |
| `reader.body` | `14px–28px`（預設 `18px`，透過 `--reader-font-size` 即時生效） | `1.4–2.2`（預設 `1.8`，透過 `--reader-line-height` 即時生效） | 400 | EPUB / OCR 文字閱讀畫布正文（使用者可於閱讀器「Aa」選單即時調整） |

### 2.5 間距、圓角與斷點（Spacing, Radius & RWD Breakpoints）

- **間距基準**：`4px` 網格（`4 / 8 / 12 / 16 / 20 / 24 / 32 / 48px`）
- **圓角規範**：
  - `radius.sm`: `6px`（按鈕、輸入框、標籤、快捷鍵鍵帽）
  - `radius.md`: `10px`（書籍卡片、筆記卡片、浮動工具列）
  - `radius.lg`: `14px`（Modal、Bottom Sheet）
- **RWD 斷點**：
  - **Desktop**：`≥ 1024px`（左側導覽列 `240px`；閱讀器支援左欄 `280px` + 畫布自適應 + 右欄 `360px`）
  - **Tablet**：`768px – 1023px`（左側導覽列可收合；閱讀器側欄以覆蓋抽屜展開）
  - **Mobile**：`< 768px`（閱讀器左右側欄改為 `fixed` 覆蓋式抽屜 `z-40` 並附半透明遮罩，點擊遮罩即收合，避免擠壓主閱讀畫布；底部抽屜／全螢幕面板以單手操作為原則）

---

## 3. 資訊架構（IA）與核心頁面清單

```text
Siftleaf
├── /login                  # 登入頁（極簡品牌介紹 + Continue with Google）
├── /library                # 書庫主頁（Inbox / Later / Archive / 全部 + 標籤／格式篩選 + 排序 + 書目編輯 + 上傳按鈕）
│   └── Modal: 上傳書籍     # 拖曳上傳 EPUB/PDF (≤100MB) + 自動解析中繼資料確認
├── /read/:bookId           # 沉浸式閱讀器（EPUB / PDF 共用外殼，預設極致專注模式）
│   ├── 左側欄（收合預設）  # TOC 目錄 / 書內全文搜尋 / PDF 頁面目錄
│   ├── 閱讀畫布（主區）    # EPUB (語意區塊＋行內格式＋插圖) 或 PDF (虛擬化渲染/縮放/選字/框選區域截圖) + 浮動工具列／點擊高亮快速編輯
│   ├── 右側欄（收合預設）  # 劃線與截圖筆記（就地編輯與跳轉）| AI 閱讀助手（真串流／摘要／拆解）| 整書總結
│   └── Modal: Obsidian 匯出 # 形態 A (整書知識筆記＋模板切換) / 形態 B (AI 原子卡片逐張微調與勾選) + 即時預覽 + 複製／下載
├── /notes                  # 全域筆記庫（跨書搜尋所有劃線與心得＋5 色語意篩選＋點擊開書跳轉）
├── /stats                  # 閱讀統計儀表板（今日/本週/本月/累計閱讀時長、完讀書單、BYOK AI Token 用量摘要）
└── /settings               # 系統設定
    ├── 外觀與閱讀預設      # 主題 (淺色/深色/暖紙色票)、4 色 Accent 切換、預設字型與閱讀模式
    ├── 螢光筆語意管理      # 自訂 5 色名稱、含義與排序
    ├── AI 設定（BYOK）     # 多 Provider / Base URL / Model / API Key（遮罩顯示）+ 測試連線
    └── Obsidian 模板管理   # 新增/編輯/複製/刪除自訂匯出模板、設為預設與圖片相對路徑前綴設定
```

---

## 4. 核心元件庫清單（Component Inventory — Figma 同步建置）

1. **基礎元件（Primitives）**：
   - `Button`（Primary / Secondary / Ghost / Danger；sm / md；含 Icon-only 與 Loading 態）
   - `Input` / `Textarea` / `Select`（Default / Focus / Error）
   - `Badge` / `Tag`（狀態標籤、格式標記 `EPUB`/`PDF`、自訂標籤）
   - `Kbd`（鍵盤快捷鍵鍵帽，如 `[`、`]`、`S`、`?`）
   - `Tabs` / `SegmentedControl`（用於 Inbox/Later/Archive、EPUB 分頁/捲動切換）
   - `Toggle` / `Slider`（閱讀器字級、行距、主題選擇器）
2. **業務元件（Domain Components）**：
   - `BookCard`（書庫列表卡片：書名、作者、格式 Badge `EPUB`/`PDF`、視覺化進度條、狀態切換與防誤刪二次確認）
   - `ReaderAppearancePopover`（閱讀器頂部工具列「Aa」彈出選單：即時切換 4 色強調色（預設鼠尾草綠）、跟隨系統/淺色/深色/暖紙 中文主題色票、無襯線/明體字體、字級 `14–28px`、行距 `1.4–2.2`、欄寬、段落間距、對齊與字距，並附重設排版）
   - `HighlightToolbar`（選字浮動工具列，EPUB 與電子版 PDF 共用：5 色語意圓點、AI 解釋／翻譯／自訂提問）
   - `NoteItemCard`（側欄筆記卡：左側色條、原文引用或 PDF 截圖縮圖、點擊跳轉原文、就地編輯心得與換色、刪除確認）
   - `PdfCropOverlay`（PDF 區域框選截圖遮罩與確認工具列）
   - `AiAssistantPanel`（即時串流回應區、快捷動作 Chips：本章摘要／全書摘要／生成原子卡片、一鍵存入筆記或寫入整書總結）
   - `ObsidianExportModal`（置中大彈窗：形態 A/B 切換、分組方式／卡片切換、即時 Markdown 預覽、一鍵複製 Markdown、書名 slug 下載 `.md`/`.zip`）
   - `ConfirmActionButton` / `ConfirmDialog`（危險操作如刪除書籍／筆記的防誤刪二次確認互動）
3. **共通互動與視覺細節**：
   - **彈窗與浮層關閉一致性**：所有 Modal（上傳書籍、快捷鍵速查表、Obsidian 匯出）與 Popover（「Aa」外觀選單）均須支援 `Esc` 鍵、點擊外部遮罩與明確關閉按鈕。
   - **閱讀進度條**：閱讀器工具列下方顯示 `2px` 高度的極細進度條（`var(--accent-primary)`／`var(--border-subtle)`），即時反映當前章節或 PDF 頁碼進度。
   - **EPUB 語意排版**：閱讀畫布針對安全語意元素（`h1`–`h3`、`p`、`blockquote`、`ul`/`ol`、`strong`/`em`/`code`、書內插圖 `figure`/`img`）套用層級間距與引文左邊條，全數使用 CSS Variables 適配三套主題；點擊既有劃線 `<mark>` 彈出精簡快速編輯浮層。
   - **極簡主題捲動軸**：全站捲動軸採 `6px` 圓角細滑塊與透明軌道，透過 `--scrollbar-thumb` / `--scrollbar-thumb-hover` 隨 Light / Dark / Sepia 三套主題自動適配。
   - **設定頁視覺化標籤**：主題選項以中文名稱（淺色／深色／暖紙）搭配迷你色塊預覽；強調色以中文名稱（沉穩藍／暖琥珀／鼠尾草綠／極簡中性）搭配色票圓點。

---

## 5. 關鍵互動流程與原型串接（Interactive Prototype Flows）

以下 4 條核心操作路徑將於 Figma 建立互動原型（Prototype）供評審與開發對照：

1. **Flow A：書庫 → 極致專注閱讀 → 展開側欄**
   - `Library (Inbox)` 點擊任一書籍卡片 → 進入 `Reader (Focus Mode)`（純淨畫布）→ 點擊右上側欄鍵或按 `]` → 展開 `Reader (Notes & AI Sidebar)`。
2. **Flow B：選字劃線 → 加註心得 / AI 即時解釋**
   - `Reader` 選取段落 → 顯示 `HighlightToolbar` → 選色劃線並寫入心得，或點擊「AI 解釋」於右側欄串流回應並一鍵存入筆記。
3. **Flow C：PDF 區域框選截圖 → 圖片筆記**
   - `PDF Reader` 點擊截圖鈕（或按 `S`）→ 拖曳框選圖表區域 → 確認擷取並選擇語意顏色／輸入心得 → 即時出現在右側筆記欄。
4. **Flow D：Obsidian 客製化匯出（雙形態）**
   - `Reader` 點擊「匯出至 Obsidian」→ 開啟 `ObsidianExportModal` → 切換「整書知識筆記」與「AI 原子卡片拆解（`04_Cards`）」→ 即時預覽 Markdown 與相對路徑圖片結構 → 一鍵下載 `.zip`。

---

## 6. 評審檢查清單（Design Sign-off Checklist）

- [x] 視覺氛圍（簡潔高效型）與 3 套閱讀主題（Light / Dark / Sepia）+ 4 套可切換 Accent 色系已確認。
- [x] 品牌 Logo 已定案為 **方向 A（交疊書頁 S / Folded Leaf）**。
- [x] 閱讀器預設極致專注模式、側欄展開配置與 Mobile RWD Bottom Sheet 互動與 Figma 設計稿已確認。
