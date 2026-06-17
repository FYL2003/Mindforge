/**
 * src/lib/db.js  —  unified data layer
 *
 * VITE_BACKEND=localStorage   → browser only (default)
 * VITE_BACKEND=pocketbase     → PocketBase
 * VITE_BACKEND=postgres       → Express + PostgreSQL backend
 */

// ── localStorage adapter ──────────────────────────────────────────────────────
function genId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}
function readAll(key) {
  try { return JSON.parse(localStorage.getItem(key) || '[]'); }
  catch { return []; }
}
function writeAll(key, items) {
  localStorage.setItem(key, JSON.stringify(items));
}
function parseSortKey(sortKey) {
  const desc = sortKey.startsWith('-');
  return { field: desc ? sortKey.slice(1) : sortKey, desc };
}

function createLocalCollection(storageKey) {
  return {
    list(sortKey = '-created_date', limit = 10000) {
      return Promise.resolve().then(() => {
        const items = readAll(storageKey);
        const { field, desc } = parseSortKey(sortKey);
        items.sort((a, b) => {
          const av = a[field] ?? '', bv = b[field] ?? '';
          return desc ? (av < bv ? 1 : -1) : (av > bv ? 1 : -1);
        });
        return items.slice(0, limit);
      });
    },
    filter(predicate) {
      return Promise.resolve().then(() =>
        readAll(storageKey).filter(item =>
          Object.entries(predicate).every(([k, v]) => item[k] === v)
        )
      );
    },
    get(id) {
      return Promise.resolve().then(() =>
        readAll(storageKey).find(i => i.id === id) ?? null
      );
    },
    create(data) {
      return Promise.resolve().then(() => {
        const items = readAll(storageKey);
        const now = new Date().toISOString();
        const newItem = { ...data, id: genId(), created_date: now, updated_date: now };
        items.push(newItem);
        writeAll(storageKey, items);
        return newItem;
      });
    },
    update(id, data) {
      return Promise.resolve().then(() => {
        const items = readAll(storageKey);
        const idx = items.findIndex(i => i.id === id);
        if (idx === -1) throw new Error(`Item ${id} not found in ${storageKey}`);
        items[idx] = { ...items[idx], ...data, updated_date: new Date().toISOString() };
        writeAll(storageKey, items);
        return items[idx];
      });
    },
    delete(id) {
      return Promise.resolve().then(() =>
        writeAll(storageKey, readAll(storageKey).filter(i => i.id !== id))
      );
    },
  };
}

// ── PostgreSQL adapter (via Express API) ──────────────────────────────────────
// VITE_API_URL is empty in both Docker and dev — requests use relative paths.
// Docker: nginx proxies /api/* to the api container.
// Dev:    Vite dev server proxies /api/* to localhost:3001 (vite.config.js).
const _rawApiUrl = import.meta.env.VITE_API_URL ?? '';
const API_URL = _rawApiUrl === '' ? '' : _rawApiUrl.replace(/\/$/, '');

async function apiFetch(path, options = {}) {
  const res = await fetch(`${API_URL}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `API error ${res.status}`);
  }
  if (res.status === 204) return null;
  return res.json();
}

function createPgCollection(apiPath) {
  return {
    async list(sortKey = '-created_date', limit = 10000) {
      return apiFetch(`${apiPath}?sort=${encodeURIComponent(sortKey)}&limit=${limit}`);
    },
    async filter(predicate) {
      const params = Object.entries(predicate)
        .map(([k, v]) => `filter[${k}]=${encodeURIComponent(v)}`)
        .join('&');
      return apiFetch(`${apiPath}?${params}&limit=10000`);
    },
    async get(id) {
      try { return await apiFetch(`${apiPath}/${id}`); }
      catch (e) { if (e.message.includes('404') || e.message.includes('Not found')) return null; throw e; }
    },
    async create(data) {
      const { id, created_date, updated_date, ...body } = data;
      return apiFetch(apiPath, { method: 'POST', body: JSON.stringify(body) });
    },
    async update(id, data) {
      const { id: _id, created_date, ...body } = data;
      return apiFetch(`${apiPath}/${id}`, { method: 'PATCH', body: JSON.stringify(body) });
    },
    async delete(id) {
      await apiFetch(`${apiPath}/${id}`, { method: 'DELETE' });
    },
  };
}

// ── PocketBase adapter ────────────────────────────────────────────────────────
const PB_URL = (import.meta.env.VITE_PB_URL || 'http://localhost:8090').replace(/\/$/, '');

async function pbRequest(path, options = {}) {
  const res = await fetch(`${PB_URL}/api/collections${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || `PocketBase HTTP ${res.status}`);
  }
  if (res.status === 204) return null;
  return res.json();
}

function fromPb(record) {
  if (!record) return null;
  const { id, created, updated, collectionId, collectionName, expand, ...rest } = record;
  return { ...rest, id, created_date: created, updated_date: updated };
}

function toPb(data) {
  const { id, created_date, updated_date, created, updated, ...rest } = data;
  return rest;
}

function createPbCollection(pbCollection) {
  return {
    async list(sortKey = '-created_date', limit = 10000) {
      const desc = sortKey.startsWith('-');
      const field = desc ? sortKey.slice(1) : sortKey;
      const pbField = field === 'created_date' ? 'created' : field === 'updated_date' ? 'updated' : field;
      const sort = desc ? `-${pbField}` : pbField;
      const data = await pbRequest(`/${pbCollection}/records?perPage=${limit}&sort=${sort}`);
      return (data.items || []).map(fromPb);
    },
    async filter(predicate) {
      const filterStr = Object.entries(predicate)
        .map(([k, v]) => `${k}="${String(v).replace(/"/g, '\\"')}"`)
        .join('&&');
      const data = await pbRequest(`/${pbCollection}/records?perPage=10000&filter=${encodeURIComponent(filterStr)}`);
      return (data.items || []).map(fromPb);
    },
    async get(id) {
      try { return fromPb(await pbRequest(`/${pbCollection}/records/${id}`)); }
      catch (e) { if (e.message.includes('404')) return null; throw e; }
    },
    async create(data) {
      return fromPb(await pbRequest(`/${pbCollection}/records`, {
        method: 'POST', body: JSON.stringify(toPb(data)),
      }));
    },
    async update(id, data) {
      return fromPb(await pbRequest(`/${pbCollection}/records/${id}`, {
        method: 'PATCH', body: JSON.stringify(toPb(data)),
      }));
    },
    async delete(id) {
      await pbRequest(`/${pbCollection}/records/${id}`, { method: 'DELETE' });
    },
  };
}

// ── Export ────────────────────────────────────────────────────────────────────
const backend = import.meta.env.VITE_BACKEND || 'localStorage';

export const db = backend === 'postgres'
  ? {
      Deck:         createPgCollection('/api/decks'),
      Flashcard:    createPgCollection('/api/flashcards'),
      StudySession: createPgCollection('/api/study_sessions'),
    }
  : backend === 'pocketbase'
  ? {
      Deck:         createPbCollection('decks'),
      Flashcard:    createPbCollection('flashcards'),
      StudySession: createPbCollection('study_sessions'),
    }
  : {
      Deck:         createLocalCollection('lfa_decks'),
      Flashcard:    createLocalCollection('lfa_flashcards'),
      StudySession: createLocalCollection('lfa_sessions'),
    };

export const activeBackend = backend;
export const apiUrl = API_URL;
export const pbUrl  = PB_URL;
