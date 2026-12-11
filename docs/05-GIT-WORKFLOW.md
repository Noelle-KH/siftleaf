# Siftleaf — Git 版本控制與發版規範（Git Workflow & Release Policy）

| 項目 | 內容 |
|---|---|
| **產品名稱** | **Siftleaf** |
| **文件版本** | v1.0（Draft — 待評審） |
| **分支模型** | 輕量 GitHub Flow（`main` + Milestone／Feature 分支） |
| **版本號標準** | Semantic Versioning 2.0.0（SemVer）＋ `CHANGELOG.md` |

---

## 1. 分支策略（Branching Strategy）

兼顧個人開發效率與未來多人協作／商業化的穩定性，採用簡潔的 **GitHub Flow**：

| 分支名稱 | 用途與規則 |
|---|---|
| `main` | **受保護主分支（永遠可部署）**。任何時候 `main` 都必須通過 `typecheck`、`lint`、`test` 與覆蓋率門檻；禁止直接提交未測試的半成品程式碼。 |
| `feat/<scope>` | 新功能或里程碑開發分支（例如 `feat/m0-scaffold`、`feat/m1-auth-prefs`、`feat/m5-obsidian-export`）。 |
| `fix/<scope>` | Bug 修復分支（須先補上能重現該 Bug 的失敗測試，再修復通過）。 |
| `docs/<scope>` | 純文件調整分支（如 PRD、架構文件、README 更新）。 |
| `refactor/<scope>` | 純重構分支（不改變外部行為，既有測試須全綠）。 |
| `chore/<scope>` | 依賴升級、CI/CD 設定、建置腳本維護。 |

### 合併規則
- 每個 Milestone 或獨立功能完成、全套測試綠燈後，合併回 `main`（採 `--no-ff` 保留清晰里程碑脈絡）。
- 合併完成後**保留**已合併的短期分支，維持 Git tree 原樣以利回溯。

---

## 2. Commit Message 規範（Conventional Commits）

所有 Commit 統一遵循 [Conventional Commits 1.0.0](https://www.conventionalcommits.org/) 格式：

```text
<type>(<scope>): <subject>

[optional body]
```

### 允許的 `type` 清單
| Type | 使用時機 |
|---|---|
| `feat` | 新增使用者可見功能或 API |
| `fix` | 修復 Bug（必含對應回歸測試） |
| `test` | 新增或強化單元／整合／E2E 測試 |
| `refactor` | 重構程式碼（無新增功能、無修 Bug） |
| `docs` | 僅異動文件（`docs/`、`README.md`、`CHANGELOG.md`） |
| `style` | 純格式排版或 CSS 樣式微調（不影響邏輯） |
| `perf` | 效能優化（如 PDF 虛擬化、查詢索引） |
| `chore` | 建置設定、套件更新、Git Hooks |
| `ci` | CI/CD 工作流設定（GitHub Actions / Render / Cloudflare） |

### 建議的 `scope` 清單
`shared`、`api`、`web`、`auth`、`library`、`reader`、`annotations`、`ai`、`export`、`db`、`design-system`、`docs`

### TDD 與 Commit 節奏原則
- **每個提交都應維持可編譯與測試綠燈**：一個完整的 `Red → Green → Refactor` 循環完成後再提交，避免把紅燈或無法編譯的狀態推上遠端。
- **單一職責提交**：文件修改、重構與新功能盡量分開提交，方便 `git bisect` 追蹤與 `CHANGELOG` 彙整。

**範例**：
- `docs(pdlc): finalize PRD, Design Spec, SAD, Test Plan and Git Workflow`
- `feat(shared): implement Obsidian template renderer with YAML escaping`
- `fix(reader): fallback to TextQuote selector when EPUB CFI drifts`

---

## 3. 語意化版本控制與發版流程（SemVer & Tagging）

採用 `vMAJOR.MINOR.PATCH` 版本號規範：

| 階段 | 版本號範例 | 說明 |
|---|---|---|
| **開發里程碑（M0–M5）** | `v0.0.1` → `v0.1.0` → `v0.2.0` … `v0.5.0` | 每個 Milestone 驗收通過合併回 `main` 後，打上對應預發布／開發版 Tag。 |
| **MVP 正式上線** | **`v1.0.0`** | 完成 M0–M5、所有 PRD 驗收標準（`FR-01`–`FR-09`）通過且雲端環境（Cloudflare Pages + Render + Turso + R2）驗證無誤。 |
| **Phase 2 功能擴充** | `v1.1.0`, `v1.2.0` | 向下相容的新功能（如 PWA 離線同步、跨書搜尋、PDF AI OCR）。 |
| **緊急修復（Hotfix）** | `v1.0.1`, `v1.0.2` | 不改動既有契約的錯誤修正或資安修補。 |

### 發版與 `CHANGELOG.md` 步驟
1. 更新根目錄 `CHANGELOG.md`（依 Keep a Changelog 分類：`Added`、`Changed`、`Fixed`、`Security`）。
2. 更新 `package.json` 版本號並提交：`chore(release): prepare vX.Y.Z`。
3. 建立帶註解的 Git Tag：`git tag -a vX.Y.Z -m "Release vX.Y.Z — <摘要>"`。
4. 推送至遠端：`git push origin main --follow-tags`（自動觸發 Cloudflare Pages 與 Render 部署）。

---

## 4. 本地品質閘道與機密防護（Git Hooks & `.gitignore`）

### 4.1 自動化 Git Hooks（於 M0 透過 `simple-git-hooks` 或 `husky` 建置）
- **`commit-msg`**：驗證 Commit Message 是否符合 Conventional Commits 格式。
- **`pre-commit`**：透過 `lint-staged` 對本次暫存檔案執行 Prettier / ESLint 與 TypeScript 型別檢查，快速攔截低級錯誤。
- **`pre-push`**：執行 `pnpm test`，確保推送前所有單元與整合測試 100% 綠燈。

### 4.2 `.gitignore` 與機密資訊零外洩規範
嚴禁將任何機密資訊或本地資料檔案提交至 Git 歷史紀錄，`.gitignore` 必須強制排除：
- 環境變數與金鑰：`.env`、`.env.local`、`.env.*.local`（僅提交不含真實密鑰的 `.env.example`）
- 本地資料庫與檔案：`*.db`、`*.db-wal`、`*.db-shm`、`*.sqlite*`、`storage/`（本地開發用上傳書檔）
- 建置與測試產物：`node_modules/`、`dist/`、`coverage/`、`playwright-report/`、`test-results/`

---

## 5. Milestone 合併前檢查清單（Definition of Done）

每個 Milestone（M0–M8+）在 **`feat/` 分支合併至 `main` 前**必須依序完成並全部勾選：
- [ ] **自動化品質閘道全綠**：對應需求之 TDD 測試案例（正常流＋邊界／異常流）全部通過，且 `pnpm typecheck`、`pnpm lint`、`pnpm test:coverage`（達覆蓋率門檻）與 `pnpm test:e2e`（自動啟動前後端，涵蓋 Desktop 與 Mobile）皆全數通過。
- [ ] **本機實測驗收（仍在 Feature 分支）**：涉及 UI／互動體驗變動時，先於功能分支啟動本機伺服器供使用者實測；任何手感問題或 Bug 直接在同分支補上 TDD 回歸測試並修正，確認驗收通過後再關閉伺服器。
- [ ] **安全與整潔稽核**：無硬編碼 API Key、`.env`、測試用真實個人書籍檔案或未清理的 `console.log`。
- [ ] **活文件與變更同步（同分支收尾）**：同步更新 `docs/01-PRD.md` AC 勾選狀態、`docs/04-TEST-PLAN.md` 里程碑狀態、`CHANGELOG.md`（`[Unreleased]` 或正式版號）與 `README.md`；確認 PRD／Design／SAD 維持活文件單一事實來源（不另開版本附錄小節）。
- [ ] **合併與發版**：以 `--no-ff` 合併回 `main`（保留分支歷史）；若為正式發版則依第 3 節更新版號並建立 SemVer Tag 後推送。

---

## 6. 評審檢查清單（Git Workflow Sign-off Checklist）

- [x] 分支策略（GitHub Flow + Milestone 分支）與 Conventional Commits 規範已確認。
- [x] SemVer 版本號推進（`v0.0.1` → `v0.5.0` → `v1.0.0`）與 Git Hooks 本地品質閘道已確認。
