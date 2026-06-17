/**
 * MindForge API — Express + PostgreSQL
 *
 * Routes:
 *   GET    /api/<collection>               list (sort, limit, filter[field]=value)
 *   GET    /api/<collection>/:id           single record
 *   POST   /api/<collection>               create
 *   PATCH  /api/<collection>/:id           partial update
 *   DELETE /api/<collection>/:id           delete
 *   GET    /api/health                     liveness check
 *   GET    /api/export                     full DB export (JSON)
 *   POST   /api/import                     import JSON, deduplicates automatically
 */

const express   = require('express');
const cors      = require('cors');
const { Pool }  = require('pg');

const app  = express();
const port = process.env.PORT || 3001;
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

app.use(cors());
app.use(express.json({ limit: '20mb' }));

// ── ID generator ──────────────────────────────────────────────────────────────
async function initHelpers() {
  await pool.query(`
    CREATE OR REPLACE FUNCTION gen_id() RETURNS TEXT AS $$
    SELECT to_hex(floor(extract(epoch FROM clock_timestamp()) * 1000)::bigint)
        || '-'
        || substr(md5(random()::text), 1, 7);
    $$ LANGUAGE SQL VOLATILE;
  `);
}

// ── Schema ────────────────────────────────────────────────────────────────────
async function initSchema() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS decks (
      id           TEXT PRIMARY KEY DEFAULT gen_id(),
      title        TEXT NOT NULL,
      description  TEXT,
      icon         TEXT,
      color        TEXT,
      created_date TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_date TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS flashcards (
      id               TEXT PRIMARY KEY DEFAULT gen_id(),
      deck_id          TEXT REFERENCES decks(id) ON DELETE CASCADE,
      front_text       TEXT NOT NULL,
      back_text        TEXT NOT NULL DEFAULT '',
      hint             TEXT,
      front_image_url  TEXT,
      back_image_url   TEXT,
      audio_url        TEXT,
      ease_factor      NUMERIC   NOT NULL DEFAULT 2.5,
      interval         INTEGER   NOT NULL DEFAULT 0,
      repetitions      INTEGER   NOT NULL DEFAULT 0,
      next_review      TIMESTAMPTZ,
      last_reviewed    TIMESTAMPTZ,
      total_reviews    INTEGER   NOT NULL DEFAULT 0,
      correct_reviews  INTEGER   NOT NULL DEFAULT 0,
      created_date     TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_date     TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS study_sessions (
      id               TEXT PRIMARY KEY DEFAULT gen_id(),
      deck_id          TEXT,
      deck_ids         JSONB    NOT NULL DEFAULT '[]'::jsonb,
      mode             TEXT,
      cards_studied    INTEGER  NOT NULL DEFAULT 0,
      correct_answers  INTEGER  NOT NULL DEFAULT 0,
      duration_seconds INTEGER  NOT NULL DEFAULT 0,
      session_date     TEXT,
      created_date     TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_date     TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE INDEX IF NOT EXISTS idx_flashcards_deck_id     ON flashcards(deck_id);
    CREATE INDEX IF NOT EXISTS idx_flashcards_next_review ON flashcards(next_review);
    CREATE INDEX IF NOT EXISTS idx_sessions_deck_id       ON study_sessions(deck_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_date          ON study_sessions(session_date);
  `);
  console.log('Schema ready.');

  // ── Repair any existing rows with null spaced-repetition fields ────────────
  // This handles cards created before the NOT NULL DEFAULT was in place,
  // or imported without SR values, which would cause 500s in the Study page.
  const { rowCount } = await pool.query(`
    UPDATE flashcards
    SET
      ease_factor     = COALESCE(ease_factor,     2.5),
      interval        = COALESCE(interval,         0),
      repetitions     = COALESCE(repetitions,      0),
      total_reviews   = COALESCE(total_reviews,    0),
      correct_reviews = COALESCE(correct_reviews,  0)
    WHERE
      ease_factor     IS NULL
      OR interval     IS NULL
      OR repetitions  IS NULL
      OR total_reviews   IS NULL
      OR correct_reviews IS NULL
  `);
  if (rowCount > 0) {
    console.log(`Repaired ${rowCount} flashcard(s) with null SR fields.`);
  }
}

// ── Column whitelist ──────────────────────────────────────────────────────────
const COLUMNS = {
  decks: new Set(['title', 'description', 'icon', 'color']),
  flashcards: new Set([
    'deck_id', 'front_text', 'back_text', 'hint',
    'front_image_url', 'back_image_url', 'audio_url',
    'ease_factor', 'interval', 'repetitions',
    'next_review', 'last_reviewed',
    'total_reviews', 'correct_reviews',
  ]),
  study_sessions: new Set([
    'deck_id', 'deck_ids', 'mode',
    'cards_studied', 'correct_answers', 'duration_seconds', 'session_date',
  ]),
};

// SR fields that must never be null — enforce defaults on write
const SR_DEFAULTS = {
  ease_factor:     2.5,
  interval:        0,
  repetitions:     0,
  total_reviews:   0,
  correct_reviews: 0,
};

// JSONB columns require an explicit JSON string — node-pg does NOT auto-serialize
// JS arrays/objects for JSONB parameters. Passing a raw JS array sends it as a
// PostgreSQL array literal {id1,id2} which Postgres rejects with:
// "invalid input syntax for type json"
const JSONB_COLS = new Set(['deck_ids']);

function sanitise(table, body) {
  const allowed = COLUMNS[table];
  const out = {};
  for (const [key, val] of Object.entries(body)) {
    if (!allowed.has(key)) continue;
    if (JSONB_COLS.has(key)) {
      // Must be a JSON string, never a raw JS array
      out[key] = typeof val === 'string' ? val : JSON.stringify(val ?? []);
    } else if (table === 'flashcards' && key in SR_DEFAULTS) {
      // Enforce SR defaults: treat null/undefined/NaN as the default value
      const n = Number(val);
      out[key] = (val === null || val === undefined || isNaN(n))
        ? SR_DEFAULTS[key]
        : n;
    } else {
      out[key] = val;
    }
  }
  return out;
}

// ── Sort / filter helpers ─────────────────────────────────────────────────────
const SORT_COLS = new Set([
  'id', 'created_date', 'updated_date', 'title', 'session_date',
  'next_review', 'last_reviewed', 'deck_id', 'front_text',
]);

function parseSortParam(raw = '-created_date') {
  const desc  = raw.startsWith('-');
  const field = desc ? raw.slice(1) : raw;
  const safe  = SORT_COLS.has(field) ? field : 'created_date';
  return { field: safe, desc };
}

function parseFilters(query) {
  const filters = [];
  for (const [key, value] of Object.entries(query)) {
    if (key === 'filter' && value && typeof value === 'object' && !Array.isArray(value)) {
      for (const [field, v] of Object.entries(value)) filters.push({ field, value: v });
      continue;
    }
    if (key.startsWith('filter[') && key.endsWith(']')) {
      filters.push({ field: key.slice(7, -1), value });
    }
  }
  return filters.filter(({ field }) => SORT_COLS.has(field));
}

// ── Generic collection router ─────────────────────────────────────────────────
function makeRouter(table) {
  const router = express.Router();

  // LIST
  router.get('/', async (req, res) => {
    try {
      const { sort = '-created_date', limit = 10000 } = req.query;
      const { field, desc } = parseSortParam(sort);
      const filters = parseFilters(req.query);
      const values = [];
      let where = '';
      if (filters.length) {
        const clauses = filters.map(({ field, value }) => {
          values.push(value);
          return `${field} = $${values.length}`;
        });
        where = 'WHERE ' + clauses.join(' AND ');
      }
      values.push(Math.min(parseInt(limit, 10) || 10000, 50000));
      const { rows } = await pool.query(
        `SELECT * FROM ${table} ${where}
         ORDER BY ${field} ${desc ? 'DESC' : 'ASC'}
         LIMIT $${values.length}`,
        values
      );
      res.json(rows);
    } catch (e) {
      console.error(`LIST ${table}:`, e.message);
      res.status(500).json({ error: e.message });
    }
  });

  // GET single
  router.get('/:id', async (req, res) => {
    try {
      const { rows } = await pool.query(
        `SELECT * FROM ${table} WHERE id = $1`, [req.params.id]
      );
      if (!rows[0]) return res.status(404).json({ error: 'Not found' });
      res.json(rows[0]);
    } catch (e) {
      console.error(`GET ${table}/${req.params.id}:`, e.message);
      res.status(500).json({ error: e.message });
    }
  });

  // CREATE
  router.post('/', async (req, res) => {
    try {
      const data = sanitise(table, req.body);
      const keys = Object.keys(data);
      if (keys.length === 0) {
        const { rows } = await pool.query(`INSERT INTO ${table} DEFAULT VALUES RETURNING *`);
        return res.json(rows[0]);
      }
      const vals   = Object.values(data);
      const cols   = keys.join(', ');
      const params = keys.map((_, i) => `$${i + 1}`).join(', ');
      const { rows } = await pool.query(
        `INSERT INTO ${table} (${cols}) VALUES (${params}) RETURNING *`,
        vals
      );
      res.json(rows[0]);
    } catch (e) {
      console.error(`CREATE ${table}:`, e.message, '\nbody:', req.body);
      res.status(500).json({ error: e.message });
    }
  });

  // UPDATE
  router.patch('/:id', async (req, res) => {
    try {
      const data = sanitise(table, req.body);
      const keys = Object.keys(data);
      if (keys.length === 0) {
        const { rows } = await pool.query(
          `UPDATE ${table} SET updated_date = now() WHERE id = $1 RETURNING *`,
          [req.params.id]
        );
        if (!rows[0]) return res.status(404).json({ error: 'Not found' });
        return res.json(rows[0]);
      }
      const vals = Object.values(data);
      const sets = keys.map((k, i) => `${k} = $${i + 1}`).join(', ');
      vals.push(req.params.id);
      const { rows } = await pool.query(
        `UPDATE ${table} SET ${sets}, updated_date = now()
         WHERE id = $${vals.length} RETURNING *`,
        vals
      );
      if (!rows[0]) return res.status(404).json({ error: 'Not found' });
      res.json(rows[0]);
    } catch (e) {
      console.error(`UPDATE ${table}/${req.params.id}:`, e.message, '\nbody:', req.body);
      res.status(500).json({ error: e.message });
    }
  });

  // DELETE
  router.delete('/:id', async (req, res) => {
    try {
      await pool.query(`DELETE FROM ${table} WHERE id = $1`, [req.params.id]);
      res.status(204).send();
    } catch (e) {
      console.error(`DELETE ${table}/${req.params.id}:`, e.message);
      res.status(500).json({ error: e.message });
    }
  });

  return router;
}

// ── Mount collection routers ──────────────────────────────────────────────────
app.use('/api/decks',          makeRouter('decks'));
app.use('/api/flashcards',     makeRouter('flashcards'));
app.use('/api/study_sessions', makeRouter('study_sessions'));

// ── Health ────────────────────────────────────────────────────────────────────
app.get('/api/health', async (_, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', backend: 'postgres' });
  } catch (e) {
    res.status(503).json({ status: 'error', error: e.message });
  }
});

// ── EXPORT  GET /api/export[?deck_id=...] ─────────────────────────────────────
// Returns a JSON snapshot suitable for re-import.
//   - No deck_id  → full snapshot of all three tables.
//   - deck_id=... → only that deck and its flashcards (study sessions excluded).
app.get('/api/export', async (req, res) => {
  const { deck_id } = req.query;
  try {
    let decks, flashcards, study_sessions;

    if (deck_id) {
      const deckRes = await pool.query('SELECT * FROM decks WHERE id = $1', [deck_id]);
      if (deckRes.rows.length === 0) {
        return res.status(404).json({ error: 'Deck not found' });
      }
      decks = deckRes;
      flashcards = await pool.query(
        'SELECT * FROM flashcards WHERE deck_id = $1 ORDER BY created_date ASC', [deck_id]
      );
      study_sessions = { rows: [] };   // sessions are not deck-scoped on export
    } else {
      [decks, flashcards, study_sessions] = await Promise.all([
        pool.query('SELECT * FROM decks         ORDER BY created_date ASC'),
        pool.query('SELECT * FROM flashcards    ORDER BY created_date ASC'),
        pool.query('SELECT * FROM study_sessions ORDER BY created_date ASC'),
      ]);
    }

    const payload = {
      exported_at:    new Date().toISOString(),
      version:        2,
      decks:          decks.rows,
      flashcards:     flashcards.rows,
      study_sessions: study_sessions.rows,
    };
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="mindforge-export-${new Date().toISOString().slice(0,10)}.json"`
    );
    res.json(payload);
  } catch (e) {
    console.error('EXPORT:', e.message);
    res.status(500).json({ error: e.message });
  }
});

// ── IMPORT  POST /api/import ──────────────────────────────────────────────────
// Accepts a JSON body with { decks, flashcards, study_sessions }.
// Deduplicates before inserting. Returns a summary.
app.post('/api/import', async (req, res) => {
  const { decks = [], flashcards = [], study_sessions = [] } = req.body;

  if (!Array.isArray(decks) || !Array.isArray(flashcards) || !Array.isArray(study_sessions)) {
    return res.status(400).json({ error: 'Invalid format: expected { decks, flashcards, study_sessions } arrays.' });
  }

  const client = await pool.connect();
  const summary = { decks: 0, flashcards: 0, study_sessions: 0, skipped: 0, errors: [] };
  const idMap   = {};   // importedId → newDbId (for FK remapping)

  try {
    await client.query('BEGIN');

    // ── 1. Decks ──────────────────────────────────────────────────────────────
    const { rows: existingDecks } = await client.query('SELECT id, title FROM decks');
    const deckByTitle = new Map(existingDecks.map(d => [d.title.toLowerCase().trim(), d.id]));

    for (const deck of decks) {
      const normTitle = (deck.title || '').toLowerCase().trim();
      if (!normTitle) { summary.skipped++; continue; }

      if (deckByTitle.has(normTitle)) {
        idMap[deck.id] = deckByTitle.get(normTitle);
        summary.skipped++;
        continue;
      }

      try {
        const { rows } = await client.query(
          `INSERT INTO decks (title, description, icon, color)
           VALUES ($1,$2,$3,$4) RETURNING id`,
          [deck.title, deck.description ?? null, deck.icon ?? null, deck.color ?? null]
        );
        idMap[deck.id] = rows[0].id;
        deckByTitle.set(normTitle, rows[0].id);
        summary.decks++;
      } catch (e) {
        summary.errors.push({ type: 'deck', label: deck.title, message: e.message });
      }
    }

    // ── 2. Flashcards ──────────────────────────────────────────────────────────
    const { rows: existingCards } = await client.query(
      'SELECT deck_id, lower(trim(front_text)) AS front_norm FROM flashcards'
    );
    const cardKeys = new Set(existingCards.map(c => `${c.deck_id}::${c.front_norm}`));

    for (const card of flashcards) {
      const mappedDeckId = idMap[card.deck_id] || card.deck_id;
      const frontNorm    = (card.front_text || '').toLowerCase().trim();
      const key          = `${mappedDeckId}::${frontNorm}`;

      if (!frontNorm || cardKeys.has(key)) { summary.skipped++; continue; }

      try {
        // Ensure SR fields are never null
        const ease_factor     = Number(card.ease_factor)     || 2.5;
        const interval        = Number(card.interval)        || 0;
        const repetitions     = Number(card.repetitions)     || 0;
        const total_reviews   = Number(card.total_reviews)   || 0;
        const correct_reviews = Number(card.correct_reviews) || 0;

        const { rows } = await client.query(
          `INSERT INTO flashcards
             (deck_id, front_text, back_text, hint,
              front_image_url, back_image_url, audio_url,
              ease_factor, interval, repetitions,
              next_review, last_reviewed,
              total_reviews, correct_reviews)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
           RETURNING id`,
          [
            mappedDeckId,
            card.front_text,
            card.back_text      ?? '',
            card.hint           ?? null,
            card.front_image_url ?? null,
            card.back_image_url  ?? null,
            card.audio_url       ?? null,
            ease_factor, interval, repetitions,
            card.next_review     ?? null,
            card.last_reviewed   ?? null,
            total_reviews, correct_reviews,
          ]
        );
        idMap[card.id] = rows[0].id;
        cardKeys.add(key);
        summary.flashcards++;
      } catch (e) {
        summary.errors.push({ type: 'flashcard', label: card.front_text?.slice(0, 50), message: e.message });
      }
    }

    // ── 3. Study sessions ──────────────────────────────────────────────────────
    // Dedup on (mode, session_date, cards_studied) — sessions have no natural
    // unique key, so this composite is the practical fingerprint.
    const { rows: existingSessions } = await client.query(
      'SELECT mode, session_date, cards_studied FROM study_sessions'
    );
    const sessionKey = s =>
      `${s.mode ?? ''}::${s.session_date ?? ''}::${Number(s.cards_studied) || 0}`;
    const sessionKeys = new Set(existingSessions.map(sessionKey));

    for (const session of study_sessions) {
      try {
        const key = sessionKey(session);
        if (sessionKeys.has(key)) { summary.skipped++; continue; }

        const mappedDeckId  = idMap[session.deck_id] || session.deck_id || null;
        const mappedDeckIds = Array.isArray(session.deck_ids)
          ? session.deck_ids.map(id => idMap[id] || id)
          : [];

        await client.query(
          `INSERT INTO study_sessions
             (deck_id, deck_ids, mode,
              cards_studied, correct_answers, duration_seconds, session_date)
           VALUES ($1,$2,$3,$4,$5,$6,$7)`,
          [
            mappedDeckId,
            JSON.stringify(mappedDeckIds),
            session.mode           ?? null,
            Number(session.cards_studied)    || 0,
            Number(session.correct_answers)  || 0,
            Number(session.duration_seconds) || 0,
            session.session_date   ?? null,
          ]
        );
        sessionKeys.add(key);
        summary.study_sessions++;
      } catch (e) {
        summary.errors.push({ type: 'session', label: session.session_date, message: e.message });
      }
    }

    await client.query('COMMIT');
    res.json({ ok: true, summary });
  } catch (e) {
    await client.query('ROLLBACK');
    console.error('IMPORT failed:', e.message);
    res.status(500).json({ error: e.message });
  } finally {
    client.release();
  }
});

// ── Startup ───────────────────────────────────────────────────────────────────
async function start() {
  for (let i = 0; i < 15; i++) {
    try {
      await pool.query('SELECT 1');
      console.log('Database connected.');
      break;
    } catch (e) {
      console.log(`Waiting for database... (${i + 1}/15) — ${e.message}`);
      await new Promise(r => setTimeout(r, 2000));
    }
  }
  await initHelpers();
  await initSchema();
  app.listen(port, '0.0.0.0', () =>
    console.log(`MindForge API running on http://0.0.0.0:${port}`)
  );
}

start().catch(err => { console.error('Fatal startup error:', err); process.exit(1); });
