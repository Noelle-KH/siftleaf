---
name: milestone-release
description: >-
  Executes the Siftleaf Milestone Definition-of-Done (DoD) verification,
  CHANGELOG update, SemVer version bump, merge to main, and Git tagging
  workflow. Use this skill when finishing a Milestone (M0-M15+), preparing a
  release (v0.1.0-v2.0.0+), or cutting a hotfix tag.
---

# Siftleaf Milestone & Release Workflow

Follow this checklist when closing a Milestone (M0–M15+) or cutting a SemVer release, per `docs/04-TEST-PLAN.md` and `docs/05-GIT-WORKFLOW.md`.

## Steps

### 1. Run Full Quality & Coverage Gates

Execute all checks from the repository root and confirm zero errors:

1. `pnpm typecheck`
2. `pnpm lint`
3. `pnpm test`
4. `pnpm test:coverage`

Verify coverage against `docs/04-TEST-PLAN.md`:

- `packages/shared`: Lines ≥ 95%, Branches ≥ 90%
- `apps/api/src/domain` & `services`: Lines ≥ 90%, Branches ≥ 85%
- `apps/api` overall: Lines ≥ 85%, Branches ≥ 80%
- `apps/web`: Lines ≥ 80%, Branches ≥ 75%

For every UI/feature Milestone, also run Playwright E2E tests (`pnpm test:e2e`, which automatically boots API + Web via `webServer` and tests Desktop `1440×900` + Mobile `390×844`) and confirm all pass.

### 1.5 Local User Verification (Still on Feature Branch)

- When a Milestone includes user-facing UI/UX changes, offer local dev server verification on the feature branch _before_ merging into `main`. On Windows, start API (`pnpm --filter @siftleaf/api dev`) and Web (`pnpm --filter @siftleaf/web dev -- --host 127.0.0.1`) separately and verify both return HTTP `200` before handing off.
- Fix any findings with TDD regression tests on the same feature branch, then shut down local servers before proceeding.

### 2. Audit Security, Hygiene & Milestone Scope

- Confirm all deliverables and TDD verification criteria for the target Milestone in `docs/04-TEST-PLAN.md` Section 5 are satisfied.
- Inspect `git status` and `git diff main...HEAD` to verify:
  - No hardcoded API keys, `.env` files, `*.db`/`*.sqlite*`, or personal EPUB/PDF files are tracked.
  - No leftover debug `console.log` statements or `.skip` tests remain.

### 3. Sync Living Docs, `CHANGELOG.md` and Version

- Sync `docs/01-PRD.md` (check off completed AC items), `docs/04-TEST-PLAN.md` (mark Milestone `✅ 已完成`), and `README.md` (feature highlights & test count) on the feature branch before merging.
- Determine the target SemVer version per `docs/05-GIT-WORKFLOW.md` (`v0.1.0`..`v0.5.0` for Milestones, `v1.0.0` for MVP, `v1.x.y` for Phase 2 / hotfixes).
- Update root `CHANGELOG.md` following Keep a Changelog sections (`Added`, `Changed`, `Fixed`, `Security`).
- Update `version` in root `package.json` (and workspace manifests if versioned in sync).
- Commit the release preparation:
  ```text
  chore(release): prepare vX.Y.Z
  ```

### 4. Merge to `main` & Create Annotated Tag

- Merge the verified Milestone branch into `main` (prefer `--no-ff` to preserve milestone history, or squash for single-scope features).
- Re-run `pnpm test` on `main` if any conflict resolution occurred.
- Create an annotated Git tag:
  ```powershell
  git tag -a vX.Y.Z -m "Release vX.Y.Z — <concise summary>"
  ```
- Preserve merged short-lived branches to keep the Git tree history intact (NEVER run `git branch -d` or `git branch -D` on merged branches).
- Confirm with the user before pushing to remote (`git push origin main --follow-tags`), since pushing triggers production/preview deployments (Cloudflare Pages / Render).
