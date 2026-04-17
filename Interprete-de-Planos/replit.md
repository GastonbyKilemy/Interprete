# Workspace

## Overview

pnpm workspace monorepo using TypeScript. Each package manages its own dependencies.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)
- **Frontend**: React + Vite (artifacts/arquipro)
- **Python**: Python 3.11 with opencv-python-headless, numpy, pytesseract, pdf2image

## Artifacts

- **arquipro** (`artifacts/arquipro/`) — ArquiPro AI web frontend, served at `/`
- **api-server** (`artifacts/api-server/`) — Express REST API, served at `/api`

## Features

- ArquiPro AI: Upload architectural floor plans (images or PDFs)
- Computer vision analysis via Python script (`scripts/analyze_plan.py`) — detects rooms and walls
- Results stored in PostgreSQL database
- REST API: `/api/plans/analyze`, `/api/plans/analyses`, `/api/plans/stats`
- History view of all past analyses

## Key Commands

- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- `pnpm --filter @workspace/api-server run dev` — run API server locally
- `pnpm --filter @workspace/arquipro run dev` — run frontend locally

See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details.
