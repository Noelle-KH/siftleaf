# Siftleaf

Distraction-free EPUB / PDF reader with BYOK AI assistance and customizable Obsidian export.

## Architecture

Monorepo managed with `pnpm` Workspaces:

- `packages/shared` — Shared Zod schemas, design system constants, reading idle timer, EPUB TextQuote / PDF coordinate helpers, AI Map-Reduce chunking, and Obsidian Markdown renderer.
- `apps/api` — Fastify + Drizzle ORM (`@libsql/client` SQLite / Turso) backend built with Hexagonal Architecture (Ports & Adapters), multi-tenant `user_id` isolation, AES-256-GCM BYOK encryption, HTTP Range streaming, SSE AI streaming, and JSZip Obsidian packaging.
- `apps/web` — React 19 + Vite + Tailwind CSS v4 frontend with Light / Dark / Sepia themes, 4 Accent color modes, Focus Mode reader shell, desktop keyboard shortcuts, and live Obsidian export preview.

## Quick Start

```bash
pnpm install
cp .env.example .env
pnpm dev
```

## Quality Gates

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm test:coverage
pnpm build
```

## Documentation

- [PRD](docs/01-PRD.md)
- [Design Spec & Tokens](docs/02-DESIGN-SPEC.md)
- [Architecture & REST API](docs/03-ARCHITECTURE.md)
- [Test Plan & TDD Strategy](docs/04-TEST-PLAN.md)
- [Git Workflow & Release Policy](docs/05-GIT-WORKFLOW.md)
- [Cloud Deployment Guide](docs/06-DEPLOYMENT.md)
