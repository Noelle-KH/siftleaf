---
name: tdd-feature
description: >-
  Guides strict Red-Green-Refactor TDD development for Siftleaf features,
  milestone tasks (M0-M15+), and bug fixes. Use this skill whenever implementing
  new functionality, API endpoints, shared utilities, UI components, or fixing
  bugs in this repository.
---

# Siftleaf TDD Feature Workflow

Follow this procedure for every feature, milestone task, or bug fix to satisfy `docs/04-TEST-PLAN.md` and `docs/03-ARCHITECTURE.md`.

## Steps

### 1. Align with Specs Before Writing Code

- Check the relevant `FR-xx` acceptance criteria in `docs/01-PRD.md` and the Requirement Traceability Matrix (RTM) in `docs/04-TEST-PLAN.md`.
- Check database tables, Ports/Adapters boundaries, and REST API contracts in `docs/03-ARCHITECTURE.md`.
- For UI work, check tokens/breakpoints in `docs/02-DESIGN-SPEC.md` (and load `figma-design-to-code` if pulling from Figma).
- **Docs-First Sync**: if the requested feature or behavior change is not yet captured in the living SSOT specs, update `docs/01-PRD.md` (add unchecked `[ ]` AC), `docs/03-ARCHITECTURE.md`, and `docs/04-TEST-PLAN.md` (RTM cases) **before** writing failing tests in Step 2 (Red), then check off `[x]` in Step 5 once verified.
- **Boundary Alignment for Guardrails & Async Flows**: before coding any validation/guardrail or batch/async workflow, explicitly align on (a) guardrail behavior (hard block vs non-blocking warning) and (b) post-completion UI state (keep summary open vs auto-close).
- Confirm you are on an appropriate feature/fix branch (`feat/<scope>` or `fix/<scope>`), not committing half-finished work directly to `main`.

### 2. Red — Write Failing Tests First

- Choose the right test layer per `docs/04-TEST-PLAN.md`:
  - **Unit (Vitest)**: `packages/shared` (Zod schemas, Obsidian template renderer, YAML escaping, slugify, coordinate normalization, TextQuote fallback), AES-256-GCM crypto/masking, idle timer, Map-Reduce chunker.
  - **Integration (Vitest + `fastify.inject()` + SQLite `:memory:`)**: HTTP contracts, auth/session cookies, **cross-tenant IDOR (`User B` vs `User A` → `404`/`403`)**, Magic Bytes & 100MB upload limits, `206 Partial Content` Range streaming, SSE `[DONE]` framing, `.zip` unpack verification.
  - **UI Component (Vitest + React Testing Library + jsdom)**: Theme/Accent token switching, Focus Mode defaults, keyboard shortcuts (including disabled-in-input guard), HighlightToolbar, ObsidianExportModal.
  - **E2E (Playwright)**: For every new or significantly changed user-facing workflow, add an end-to-end spec in `e2e/` exercising real browser + real API + real storage.
- Inject fakes (`InMemoryStorage`, `FakeAiProvider`, `FakeOAuthVerifier`)—zero real network calls.
- Run the targeted test command (e.g., `pnpm --filter <pkg> test <file>`) and **verify it fails** for the expected missing behavior.

### 3. Green — Minimal Implementation

- Write the simplest code that makes the failing tests pass without premature over-engineering.
- Enforce invariants:
  - Put shared schemas/constants/pure engines in `packages/shared`.
  - Pass `userId: string` into every business service method and filter SQL queries by `eq(table.userId, userId)`.
  - Never expose plaintext BYOK API keys in responses or logs.
- Re-run tests and confirm green.

### 4. Edge Cases, Security & Refactor

- Add missing boundary/error tests (invalid input, `401` unauthenticated, `403/404` cross-tenant IDOR, empty/oversized inputs, special YAML characters).
- Refactor for clarity, modularity, and Ports & Adapters cleanliness while keeping all tests green.

### 5. Verify Quality Gates

Run full workspace checks before committing:

- During incremental slices on a feature branch:
  - `pnpm typecheck`
  - `pnpm lint`
  - `pnpm test`
  - `pnpm test:coverage` (when completing a module or milestone)
  - `pnpm test:e2e` (required before offering local dev verification or merging any user-facing feature/fix; runs against isolated `e2e-tmp.db` / `e2e-tmp-storage/`)
  - UI self-check before handoff: verify full-viewport modal backdrops, long-text truncation (`truncate` + `shrink-0`), and shared subcomponents across single/multi-item states.
- Before merging any Milestone or UI-changing feature branch into `main`:
  - You MUST execute the `milestone-release` skill (`pnpm test:coverage`, `pnpm test:e2e`, local dev server live verification on the feature branch, living docs sync, and preserving merged branches — never deleting merged branches).

Verify coverage meets `docs/04-TEST-PLAN.md` targets:

- `packages/shared`: Lines ≥ 95%, Branches ≥ 90%
- `apps/api/src/domain` & `services`: Lines ≥ 90%, Branches ≥ 85%
- `apps/api` overall: Lines ≥ 85%, Branches ≥ 80%
- `apps/web` core components & hooks: Lines ≥ 80%, Branches ≥ 75%

Commit using Conventional Commits (`<type>(<scope>): <subject>`) only when the tree compiles cleanly and tests are 100% green.
