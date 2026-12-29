# Siftleaf — Project Rules & Agent Guidelines

**Siftleaf** is a distraction-free EPUB / PDF reader with BYOK AI assistance and Obsidian export, built as a `pnpm` monorepo (`apps/web`, `apps/api`, `packages/shared`) using TypeScript (Strict), React 19 + Vite + Tailwind CSS v4, Fastify, and SQLite (libSQL / Turso + Drizzle ORM).

## 1. Single Source of Truth (SSOT)

Always consult the relevant PDLC document before designing or changing behavior:

- **Product & Acceptance Criteria (`FR-01`–`FR-09`)**: `docs/01-PRD.md`
- **Design System & Tokens**: `docs/02-DESIGN-SPEC.md` (Figma: `https://www.figma.com/design/FxKyWFC0wvzrq6JUbWaIqm`)
- **Architecture, DB Schema & REST API**: `docs/03-ARCHITECTURE.md`
- **Test Strategy, Coverage Gates & Milestones (M0–M5)**: `docs/04-TEST-PLAN.md`
- **Git Flow, Commits & Release Policy**: `docs/05-GIT-WORKFLOW.md`
- **Living Document Rule**: keep `docs/01-PRD.md`, `docs/02-DESIGN-SPEC.md`, and `docs/03-ARCHITECTURE.md` as unified living SSOT specs—merge new requirements directly into their proper sections instead of appending version-tagged addenda; track version history in `CHANGELOG.md` and phased milestones in `docs/04-TEST-PLAN.md`.
- **Docs-First Rule**: before implementing any new feature, user-facing behavior change, or architecture adjustment, update the relevant living SSOT documents (`docs/01-PRD.md` with unchecked `[ ]` AC, `docs/03-ARCHITECTURE.md`, `docs/04-TEST-PLAN.md`, and `docs/02-DESIGN-SPEC.md` if tokens/UI patterns change) first; check off `[x]` in `docs/01-PRD.md` only after all tests and quality gates pass.

## 2. Non-Negotiable TDD Rules

- Follow strict **Red → Green → Refactor** for all production code and bug fixes. Write a failing test first and verify it fails for the expected reason before implementing.
- **100% external dependency isolation in tests**: never call real Google OAuth, LLM APIs, Cloudflare R2, or remote Turso in automated tests. Always inject fakes (`InMemoryStorage`, `FakeAiProvider`, `FakeOAuthVerifier`) and SQLite `:memory:` via Ports.
- Never use `.skip` to bypass failing tests, and never write hollow assertions (e.g., `expect(res).toBeDefined()` alone) for core logic.
- Activate the `tdd-feature` skill whenever implementing a feature, milestone task, or bug fix.
- **E2E Verification Gate for User-Facing Features**: every new or significantly changed user-facing workflow MUST include a Playwright E2E test in `e2e/` exercising the real browser + real API + real storage end-to-end, and `pnpm test:e2e` MUST pass before offering local dev verification or merging. For modal/UI changes, verify full-viewport backdrop bounds, long-text truncation (`truncate` + `shrink-0`), and real `DataTransfer` drag-and-drop where applicable. Playwright E2E runs against an isolated DB/storage (`e2e-tmp.db` / `e2e-tmp-storage/`) so it never pollutes `local.db`.

## 3. Architecture & Security Invariants

- **Hexagonal Architecture (Ports & Adapters)**: keep domain logic and services (`apps/api/src/domain`, `apps/api/src/services`) decoupled from infrastructure adapters (`apps/api/src/infra`).
- **Multi-Tenant Isolation (IDOR Prevention)**: every business service method MUST accept `userId: string`, and every user-scoped SQL query MUST filter by `eq(table.userId, userId)`.
- **Secret & BYOK Protection**:
  - Encrypt BYOK API keys with AES-256-GCM (`MASTER_ENCRYPTION_KEY`).
  - API responses must return masked keys only (e.g., `sk-proj-...8a2f`); never return plaintext keys or log them.
  - Never commit `.env`, `*.db`, `*.sqlite*`, `storage/`, or personal book files.
- **Shared Core**: place Zod schemas, Obsidian template rendering, slugify, relative path helpers, and theme/highlight constants in `packages/shared` as the single source of truth for web and api.
- **File & Streaming Safety**: validate upload MIME + Magic Bytes (`PK..` for EPUB, `%PDF-` for PDF) and enforce `≤ 100MB`; serve book files via authenticated `Range`-capable endpoints, never public R2 URLs.

## 4. Frontend & Design System Invariants

- Never hardcode hex/rgb colors for surfaces, text, borders, or accents—use CSS Variable tokens defined in `docs/02-DESIGN-SPEC.md` so **Light / Dark / Sepia** themes and **4 Accent modes** work seamlessly.
- Default reader state is **Focus Mode** (left/right sidebars collapsed on open).
- Single-key desktop shortcuts (`[`, `]`, `F`, `S`, `?`, etc.) MUST be disabled while focus is inside `<input>`, `<textarea>`, or `contenteditable` elements.
- When implementing UI from Figma, also use the built-in `figma-design-to-code` skill.

## 5. Git & Quality Gates

- Use **GitHub Flow** (`feat/<scope>`, `fix/<scope>`, `docs/<scope>`, `refactor/<scope>`, `chore/<scope>`) and **Conventional Commits** (`<type>(<scope>): <subject>`).
- Never commit red tests or broken builds. Before committing, ensure `pnpm typecheck`, `pnpm lint`, and `pnpm test` pass (plus `pnpm test:e2e` for user-facing changes).
- **Milestone Pre-Merge Sequence** (complete on the feature branch _before_ merging into `main`):
  1. Run all automated gates: `pnpm typecheck`, `pnpm lint`, `pnpm test:coverage`, and `pnpm test:e2e`.
  2. Offer local dev server verification on the feature branch when UI/UX changes are involved (on Windows, start API `pnpm --filter @siftleaf/api dev` and Web `pnpm --filter @siftleaf/web dev -- --host 127.0.0.1` separately and verify both return HTTP `200` before handing off); fix any findings with TDD regression tests on the same branch.
  3. Sync living docs on the same branch (`docs/01-PRD.md` AC checkboxes, `docs/04-TEST-PLAN.md` milestone status, `CHANGELOG.md`, and `README.md` if applicable).
  4. Merge `--no-ff` into `main`, then push (and cut a SemVer tag via `milestone-release` when releasing a version).
