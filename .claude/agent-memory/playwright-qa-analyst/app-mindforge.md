---
name: app-mindforge
description: MindForge flashcard SPA — routes, backend, selectors, and recurring defects found during QA audits
metadata:
  type: reference
---

# MindForge (flashcard-app) — QA reference

Spaced-repetition flashcard SPA. Tested at http://localhost:3000 (docker-compose, Postgres backend, nginx proxy). No auth.

## Routes
/ (Dashboard), /decks, /decks/new, /decks/:id (DeckDetail), /study, /progress, /migrate (import/export).

## Backend
Postgres via /api/* (decks, flashcards, study_sessions). Dashboard loads ALL data on visit: `/api/flashcards?limit=500`, `/api/decks?limit=10000`. Export = versioned JSON (decks/flashcards/study_sessions with SR fields). Import dedupes decks (by title) + cards (by deck+front) but NOT sessions.

## Selectors / testability
No data-testid anywhere. Front side = textarea[placeholder="Question or term..."]; back = [placeholder^="Answer or definition"]. Flip card = `.relative.w-full.aspect-[3/2]` with `.preserve-3d` inner + `.backface-hidden` faces. Rating buttons by role/name "Again|Hard|Good|Easy ...". Recommend adding data-testid before automating.

## Fixed & verified (re-audit 2026-06-17, all PASS)
- Card + deck delete now open AlertDialog ("Delete this card?" / "Delete this deck?" with card count); Cancel aborts, Delete proceeds. Confirmed.
- Progress pie sectors paint real RGB (grey/orange/green = new/due/learned); weekly bar paints indigo rgb(70,58,203). No more unresolved hsl(var()).
- Import dedups study_sessions: re-import reports study_sessions:0 added, all skipped; count stays flat.
- Long no-space content (150x"A") wraps (overflow-wrap:anywhere); documentElement scrollWidth==clientWidth on DeckDetail + Study.
- Study keyboard: Space flips, keys 1-4 rate & advance. Rating buttons DISABLED until flip (gate works), re-disabled on next card.
- Kebab menu now has "Edit Deck" (pre-filled title/desc + 12 icon picker + color swatches); rename persists via PATCH.

## DeckDetail #310 — FIXED & re-verified (2026-06-17)
- The blanket DeckDetail crash is FIXED. Fresh navigation to populated AND empty decks renders clean, 0 console errors. All previously-blocked features now PASS (toasts+undo, bulk add, in-deck search/filter, form-side Hint).
- RESIDUAL (MEDIUM, suspected): DeckDetail's useMemo at `DeckDetail-*.js:61` can STILL throw React #310 if the `/api/flashcards` query enters an error state (e.g. a 500 response) while DeckDetail is mounted — the error-state render takes a different hooks path. Observed in this run only after a malformed POST /api/flashcards returned 500. Not reachable through normal UI use. Worth making DeckDetail render hooks-stable across query loading/error/success.

## Verified-working features (2026-06-17, post-fix)
- Toasts (sonner-style, NOT in the Radix Notifications region — they portal elsewhere on body): "Deck created", "Card added", "Card updated", "Card deleted"+Undo, "Deck deleted". Toasts auto-dismiss fast; to assert text/click Undo use a MutationObserver on document.body or a polling interval that clicks the Undo button — Playwright snapshot round-trips are too slow to catch the live toast.
- Undo: deleting a card shows "Card deleted / Undo"; clicking Undo restores the card (verified in list + /api/flashcards). AlertDialog "Delete this card?" / "Delete this deck?" (deck dialog shows title + "its N cards", warns can't be undone); Cancel aborts.
- Bulk add: kebab (⋮) -> "Bulk add cards" -> textarea. Live preview "N cards will be added", button "Add N cards". Blank lines skipped; no-pipe line -> front-only card (back_text=""). Pipe = front|back. Toast "N cards added".
- In-deck search/filter sub-header: "Search cards…" filters by front_text AND back_text; All/New/Due/Learned status buttons; empty result -> "No cards match your search or filter." + "Clear filters" button (restores list + clears search).
- Add/Edit Card form has "Hint (optional)" input; persists to flashcards.hint col; pre-fills on edit.
- Edit Deck rename persists (API + UI heading).
- 150x"A" front+back wraps; documentElement scrollWidth==clientWidth (no h-scroll).
- LOW: Radix DialogContent missing aria-describedby warning still present (StudySetupModal bundle) on Add/Edit Card + Bulk add dialogs. Cosmetic.

## DB column note
/api/flashcards returns `front_text`/`back_text` (NOT front/back — db.js adapter maps them). Manual POST needs full required field set; bare {deck_id,front,back} 500s.

## Fixed this round (2026-06-17)
- Dark mode: theme toggle (aria "Toggle theme") sets html.dark, persists via localStorage 'theme', survives reload. Contrast good (text 240,241,244 on bg 13,15,22). PASS.
- Heatmap NOW FIXED: Progress "Study Streak" cells = 12x12px, identical to Dashboard "Study Activity". Previously oversized.
- Progress lazy-loaded: charts still paint (pie grey rgb129,133,152; bar indigo rgb107,98,213), Suspense resolves clean.
- Study-side Hint: hinted card shows "Show hint" button on front (before flip), reveals "💡 <hint>". flashcards table has `hint` column. Study keyboard 1-4 + space still works.
- LOW: "due" count differs Dashboard (40) vs Progress (5) — inconsistent definitions.

## Handled well
XSS-safe (script tags rendered as text), markdown preview on card back works (bold/italic/code/lists/quote), unicode/emoji fine, malformed-import JSON shows inline parse error, deck search + empty states clean, mobile (375) uses bottom tab bar. Zero console errors except the dialog a11y warning.

## Perf
Single JS bundle index-*.js ~390KB gz / 1.12MB decoded, no code-splitting (Recharts bundled into main). Lazy-load Progress to trim initial load.

## Tooling note
browser_take_screenshot frequently times out ("waiting for fonts") — rely on browser_snapshot + browser_evaluate instead.
