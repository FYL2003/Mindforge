# MindForge

A spaced-repetition flashcard SPA. React 18 + Vite frontend, optional Express + PostgreSQL backend. Core entities: **Deck**, **Flashcard**, **StudySession**.

## Quick start

```bash
npm install
npm run dev          # Vite dev server on :5173
```

Defaults to a `localStorage` backend — no server needed.

## Backends

Selected at build time via `VITE_BACKEND`:

- `localStorage` (default) — browser-only
- `postgres` — Express API at `/api/*` (see `backend/`)
- `pocketbase` — PocketBase server

The data layer (`src/lib/db.js`) abstracts these behind a common CRUD interface, so components don't know which backend is live.

## Commands

Frontend (repo root):

- `npm run dev` — dev server, proxies `/api/*` to `localhost:3001`
- `npm run build` / `npm run preview`
- `npm run lint` / `npm run lint:fix`

Backend (`backend/`):

- `npm run dev` — `node --watch index.js` on :3001
- `npm start`

## Full stack

```bash
docker-compose up    # nginx SPA on 127.0.0.1:3000, Express API, Postgres 16
```

## Spaced repetition

SM-2 algorithm in `src/lib/spacedRepetition.js`. Cards are scored 0–5 per review; `getCardStatus` classifies each as `new` / `due` / `learned`.

## Data migration

The `/migrate` page plus `/api/export` and `/api/import` move data between backends (e.g. localStorage → Postgres).
