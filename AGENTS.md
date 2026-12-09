# Siftleaf — Project Rules & Agent Guidelines

**Siftleaf** is a distraction-free EPUB / PDF reader with BYOK AI assistance and Obsidian export, built as a `pnpm` monorepo (`apps/web`, `apps/api`, `packages/shared`) using TypeScript (Strict), React 19 + Vite + Tailwind CSS v4, Fastify, and SQLite (libSQL / Turso + Drizzle ORM).

## 1. Single Source of Truth (SSOT)

Always consult the relevant PDLC document before designing or changing behavior:

- **Product & Acceptance Criteria (`FR-01`–`FR-09`)**: `docs/01-PRD.md`
- **Design System & Tokens**: `docs/02-DESIGN-SPEC.md` (Figma: `https://www.figma.com/design/FxKyWFC0wvzrq6JUbWaIqm`)
- **Architecture, DB Schema & REST API**: `docs/03-ARCHITECTURE.md`
- **Test Strategy, Coverage Gates & Milestones (M0–M5)**: `docs/04-TEST-PLAN.md`
- **Git Flow, Commits & Release Policy**: `docs/05-GIT-WORKFLOW.md`

## 2. Non-Negotiable TDD Rules

- Follow strict **Red → Green → Refactor** for all production code and bug fixes. Write a failing test first and verify it fails for the expected reason before implementing.
- **100% external dependency isolation in tests**: never call real Google OAuth, LLM APIs, Cloudflare R2, or remote Turso in automated tests. Always inject fakes (`InMemoryStorage`, `FakeAiProvider`, `FakeOAuthVerifier`) and SQLite `:memory:` via Ports.
- Never use `.skip` to bypass failing tests, and never write hollow assertions (e.g., `expect(res).toBeDefined()` alone) for core logic.
- Activate the `tdd-feature` skill whenever implementing a feature, milestone task, or bug fix.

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
- Never commit red tests or broken builds. Before committing or reporting a task done, ensure `pnpm typecheck`, `pnpm lint`, and `pnpm test` pass.
- Activate the `milestone-release` skill when closing out a Milestone (M0–M5 or `v1.0.0`) for DoD verification, `CHANGELOG.md` updates, merging to `main`, and SemVer tagging.
