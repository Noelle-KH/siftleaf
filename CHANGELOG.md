# Changelog

All notable changes to **Siftleaf** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.0.1] - 2026-12-08

### Added
- **PRD（`docs/01-PRD.md`）**：完成產品定位（Siftleaf）、痛點對齊、MVP vs Phase 2 範圍界定、`FR-01`–`FR-09` 功能規格與可測試驗收標準。
- **設計規格與 Figma 設計系統（`docs/02-DESIGN-SPEC.md`）**：完成 Light / Dark / Sepia 三套閱讀主題、4 色可切換主強調色、5 色語意螢光筆、核心元件庫、Desktop（1440px）與 Mobile RWD（390px）高保真設計稿、可點擊互動原型，並定案品牌 Logo（方向 A：交疊書頁 S / Folded Leaf）。
- **系統架構與技術設計（`docs/03-ARCHITECTURE.md`）**：定案 TypeScript + React + Node.js（Fastify）+ SQLite（Turso / Drizzle ORM）架構，鎖定輕量雲端託管組合（Cloudflare Pages + Render + Turso + Cloudflare R2）、11 張多租戶資料表與完整 REST API 契約。
- **測試策略與 TDD 規範（`docs/04-TEST-PLAN.md`）**：訂定嚴格 Red → Green → Refactor 開發鐵律、4 層測試金字塔、覆蓋率門檻、需求可追蹤矩陣與 M0–M5 開發里程碑。
- **Git 版本控制與發版規範（`docs/05-GIT-WORKFLOW.md`）**：訂定 GitHub Flow 分支策略、Conventional Commits、SemVer 發版流程、Git Hooks 品質閘道與 `.gitignore` 機密防護。
