# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

MindForge ("flashcard-app") is a spaced-repetition flashcard SPA: React 18 + Vite frontend, optional Express + PostgreSQL backend. Three entities everywhere: **Deck**, **Flashcard**, **StudySession**.

## Commands

Frontend (repo root):
- `npm run dev` — Vite dev server on :5173, proxies `/api/*` to `localhost:3001` (see `vite.config.js`)
- `npm run build` / `npm run preview`
- `npm run lint` / `npm run lint:fix` — ESLint (flat config, `eslint.config.js`)

Backend (`backend/`):
- `npm run dev` — `node --watch index.js` on :3001
- `npm start`

Full stack: `docker-compose up` — nginx-served SPA on `127.0.0.1:3000`, Express API (internal), Postgres 16. App talks to API via nginx proxy; API uses `DATABASE_URL`.

No test runner is configured.

## Architecture

### Pluggable data layer — `src/lib/db.js`
The single most important file. Exports `db.Deck` / `db.Flashcard` / `db.StudySession`, each a collection with the same async CRUD shape: `list(sortKey, limit)`, `filter(predicate)`, `get(id)`, `create`, `update`, `delete`. Components never know which backend is live.

Backend selected at build time by `VITE_BACKEND`:
- `localStorage` (default) — browser-only, keys `lfa_decks`/`lfa_flashcards`/`lfa_sessions`
- `postgres` — Express API at `/api/*`
- `pocketbase` — PocketBase server

All adapters normalize to `{ id, created_date, updated_date, ... }`. The Postgres and Pocketbase adapters strip those generated fields before writes. When adding a field or entity, update **all three adapters** plus the backend schema/routes, or backends silently diverge.

### Backend — `backend/index.js` (single file, ~520 lines)
Generic REST: `makeRouter(table)` mounts list/get/create/patch/delete for `decks`, `flashcards`, `study_sessions`. Query params: `sort`, `limit`, `filter[field]=value`. Schema (`CREATE TABLE IF NOT EXISTS`) is created on startup with a Postgres connection retry loop. Extra routes: `/api/health`, `/api/export`, `/api/import` (dedupes). Mirrors the db.js contract exactly — keep them in sync.

### Spaced repetition — `src/lib/spacedRepetition.js`
SM-2. `calculateNextReview(card, quality0-5)` returns updated `ease_factor`/`interval`/`repetitions`/`next_review`/review counters. `getCardStatus(card)` → `new` | `due` | `learned`. `safeNum` exists because DB columns return `null` (not `undefined`), which doesn't trigger JS defaults — preserve this when touching card math.

### Frontend
- Routing in `src/App.jsx`, all pages under a shared `Layout`. Pages in `src/pages/`.
- `@/` aliases `src/`.
- TanStack Query (`src/lib/query-client.js`) wraps the db layer for caching.
- UI is shadcn/ui (Radix + Tailwind, `components.json`) in `src/components/ui/` — generated primitives, edit sparingly. Feature components in `cards/`, `deck/`, `study/`, `progress/`.

## After finishing any app change

Whenever an update to the app is complete, invoke the **playwright-qa-analyst** subagent to evaluate the running app (functionality, UX, edge cases, performance). Then turn its feedback into a concrete next-steps plan — list the issues it found, prioritized, with the fix for each — before considering the work done.

### Data migration
`/migrate` page + `/api/export`|`/api/import` move data between backends (e.g. localStorage → Postgres).
