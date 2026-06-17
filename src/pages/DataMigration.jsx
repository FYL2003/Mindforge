/**
 * src/pages/ImportExport.jsx  (mounted at /migrate for backwards compatibility)
 *
 * Two-tab UI:
 *   Export — download all PostgreSQL data as a timestamped JSON file
 *   Import — upload a previously exported file, insert missing records, skip duplicates
 *
 * No dependency on localStorage. Works entirely against the Express/PG API.
 */

import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Database, Download, Upload, CheckCircle2, AlertCircle,
  Loader2, FileJson, ChevronDown, ChevronUp, ArrowRight,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { db } from '@/lib/db';
import { cn } from '@/lib/utils';

const _raw   = import.meta.env.VITE_API_URL ?? '';
const API_URL = _raw === '' ? '' : _raw.replace(/\/$/, '');

async function apiFetch(path, options = {}) {
  const res = await fetch(`${API_URL}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `HTTP ${res.status}`);
  }
  if (res.status === 204) return null;
  return res.json();
}

// ── Export tab ────────────────────────────────────────────────────────────────

function ExportTab() {
  const [state, setState] = useState('idle'); // idle | loading | done | error
  const [stats, setStats] = useState(null);
  const [error, setError] = useState(null);
  const [decks, setDecks] = useState([]);
  const [deckId, setDeckId] = useState('all'); // 'all' | <deck id>

  useEffect(() => {
    db.Deck.list('-created_date').then(setDecks).catch(() => setDecks([]));
  }, []);

  const handleExport = async () => {
    setState('loading');
    setError(null);
    try {
      // Fetch raw JSON from the API export endpoint (optionally scoped to one deck)
      const query = deckId === 'all' ? '' : `?deck_id=${encodeURIComponent(deckId)}`;
      const res = await fetch(`${API_URL}/api/export${query}`);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `HTTP ${res.status}`);
      }
      const data = await res.json();

      // Trigger download
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url  = URL.createObjectURL(blob);
      const a    = document.createElement('a');
      a.href     = url;
      const slug = deckId === 'all'
        ? 'all'
        : (decks.find(d => d.id === deckId)?.title || 'deck')
            .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'deck';
      a.download = `mindforge-export-${slug}-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);

      setStats({
        decks:          data.decks?.length          ?? 0,
        flashcards:     data.flashcards?.length      ?? 0,
        study_sessions: data.study_sessions?.length  ?? 0,
      });
      setState('done');
    } catch (e) {
      setError(e.message);
      setState('error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <label className="text-sm font-medium text-foreground">Deck to export</label>
        <Select value={deckId} onValueChange={setDeckId}>
          <SelectTrigger className="w-full">
            <SelectValue placeholder="Select a deck" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All decks</SelectItem>
            {decks.map(d => (
              <SelectItem key={d.id} value={d.id}>{d.title}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="bg-muted/40 rounded-xl p-4 text-sm text-muted-foreground space-y-1.5">
        <p className="font-semibold text-foreground">What gets exported</p>
        {deckId === 'all' ? (
          <>
            <p>✓ All decks (title, description, icon, color)</p>
            <p>✓ All flashcards with spaced-repetition progress</p>
            <p>✓ All study session history</p>
          </>
        ) : (
          <>
            <p>✓ The selected deck (title, description, icon, color)</p>
            <p>✓ Its flashcards with spaced-repetition progress</p>
            <p>✗ Study session history is not included</p>
          </>
        )}
        <p>✓ Structured JSON — use to back up or transfer to another instance</p>
      </div>

      <AnimatePresence>
        {state === 'error' && (
          <motion.div
            initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            className="flex items-start gap-3 p-4 rounded-xl bg-destructive/10 border border-destructive/30 text-sm text-destructive"
          >
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <p>{error}</p>
          </motion.div>
        )}
      </AnimatePresence>

      {state === 'done' && stats && (
        <motion.div
          initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }}
          className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-4 space-y-3"
        >
          <div className="flex items-center gap-2 text-emerald-600 font-semibold text-sm">
            <CheckCircle2 className="w-4 h-4" /> Export successful
          </div>
          <div className="grid grid-cols-3 gap-3 text-center">
            {[
              { label: 'Decks',    n: stats.decks },
              { label: 'Cards',    n: stats.flashcards },
              { label: 'Sessions', n: stats.study_sessions },
            ].map(({ label, n }) => (
              <div key={label} className="bg-background rounded-lg p-3">
                <p className="text-xl font-bold font-display">{n}</p>
                <p className="text-xs text-muted-foreground">{label}</p>
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            File downloaded to your Downloads folder.
            Keep it somewhere safe — use it to restore or migrate your data.
          </p>
        </motion.div>
      )}

      <Button
        className="w-full gap-2"
        onClick={handleExport}
        disabled={state === 'loading'}
      >
        {state === 'loading'
          ? <><Loader2 className="w-4 h-4 animate-spin" /> Preparing export…</>
          : <><Download className="w-4 h-4" /> {deckId === 'all' ? 'Export all data' : 'Export deck'} (.json)</>}
      </Button>
    </div>
  );
}

// ── Import tab ────────────────────────────────────────────────────────────────

function ImportTab() {
  const navigate    = useNavigate();
  const fileRef     = useRef(null);
  const [file,      setFile]      = useState(null);
  const [preview,   setPreview]   = useState(null);   // parsed JSON stats
  const [parseErr,  setParseErr]  = useState(null);
  const [state,     setState]     = useState('idle'); // idle|loading|done|error
  const [result,    setResult]    = useState(null);
  const [importErr, setImportErr] = useState(null);
  const [showErrs,  setShowErrs]  = useState(false);

  const handleFile = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setFile(f);
    setPreview(null);
    setParseErr(null);
    setResult(null);
    setState('idle');

    try {
      const text = await f.text();
      const data = JSON.parse(text);

      if (!data.decks || !data.flashcards) {
        throw new Error('File is missing required fields (decks, flashcards). Is this a valid MindForge export?');
      }

      setPreview({
        decks:          data.decks?.length          ?? 0,
        flashcards:     data.flashcards?.length      ?? 0,
        study_sessions: (data.study_sessions ?? []).length,
        exported_at:    data.exported_at ?? 'unknown',
        version:        data.version     ?? 1,
        raw:            data,
      });
    } catch (e) {
      setParseErr(e.message);
    }
  };

  const handleImport = async () => {
    if (!preview) return;
    setState('loading');
    setImportErr(null);
    setResult(null);
    try {
      const res = await apiFetch('/api/import', {
        method:  'POST',
        body:    JSON.stringify(preview.raw),
      });
      setResult(res.summary);
      setState('done');
    } catch (e) {
      setImportErr(e.message);
      setState('error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-muted/40 rounded-xl p-4 text-sm text-muted-foreground space-y-1.5">
        <p className="font-semibold text-foreground">How import works</p>
        <p>✓ Upload a JSON file exported from MindForge</p>
        <p>✓ Duplicates are skipped — decks matched by title, cards by deck + front text</p>
        <p>✓ Relationships between decks and cards are preserved</p>
        <p>✓ Spaced-repetition progress is restored</p>
        <p>✓ Safe to run multiple times — never creates duplicates</p>
      </div>

      {/* File picker */}
      <div
        onClick={() => fileRef.current?.click()}
        className={cn(
          'border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-colors',
          file ? 'border-primary/40 bg-primary/5' : 'border-border hover:border-primary/30 hover:bg-muted/30'
        )}
      >
        <input ref={fileRef} type="file" accept=".json,application/json" className="hidden" onChange={handleFile} />
        <FileJson className={cn('w-8 h-8 mx-auto mb-3', file ? 'text-primary' : 'text-muted-foreground')} />
        {file ? (
          <>
            <p className="font-medium text-sm">{file.name}</p>
            <p className="text-xs text-muted-foreground mt-1">
              {(file.size / 1024).toFixed(1)} KB — click to change
            </p>
          </>
        ) : (
          <>
            <p className="font-medium text-sm">Click to select export file</p>
            <p className="text-xs text-muted-foreground mt-1">mindforge-export-*.json</p>
          </>
        )}
      </div>

      {/* Parse error */}
      {parseErr && (
        <div className="flex items-start gap-3 p-4 rounded-xl bg-destructive/10 border border-destructive/30 text-sm text-destructive">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <p>{parseErr}</p>
        </div>
      )}

      {/* Preview */}
      {preview && state !== 'done' && (
        <motion.div
          initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
          className="bg-card border border-border/50 rounded-xl p-4 space-y-4"
        >
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold">File preview</p>
            <span className="text-xs text-muted-foreground">
              Exported {new Date(preview.exported_at).toLocaleDateString()}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-3 text-center">
            {[
              { label: 'Decks',    n: preview.decks },
              { label: 'Cards',    n: preview.flashcards },
              { label: 'Sessions', n: preview.study_sessions },
            ].map(({ label, n }) => (
              <div key={label} className="bg-muted/50 rounded-lg p-3">
                <p className="text-xl font-bold font-display">{n}</p>
                <p className="text-xs text-muted-foreground">{label}</p>
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            Records already in your database will be skipped automatically.
          </p>
        </motion.div>
      )}

      {/* Import error */}
      {state === 'error' && importErr && (
        <div className="flex items-start gap-3 p-4 rounded-xl bg-destructive/10 border border-destructive/30 text-sm text-destructive">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <p>{importErr}</p>
        </div>
      )}

      {/* Result */}
      {state === 'done' && result && (
        <motion.div
          initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }}
          className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-4 space-y-4"
        >
          <div className="flex items-center gap-2 text-emerald-600 font-semibold text-sm">
            <CheckCircle2 className="w-4 h-4" /> Import complete
          </div>
          <div className="grid grid-cols-3 gap-3 text-center text-sm">
            <div className="bg-background rounded-lg p-3">
              <p className="text-xl font-bold text-emerald-600">{result.decks}</p>
              <p className="text-xs text-muted-foreground">Decks added</p>
            </div>
            <div className="bg-background rounded-lg p-3">
              <p className="text-xl font-bold text-emerald-600">{result.flashcards}</p>
              <p className="text-xs text-muted-foreground">Cards added</p>
            </div>
            <div className="bg-background rounded-lg p-3">
              <p className="text-xl font-bold text-emerald-600">{result.study_sessions}</p>
              <p className="text-xs text-muted-foreground">Sessions added</p>
            </div>
          </div>
          <div className="flex items-center justify-between text-xs text-muted-foreground px-1">
            <span>{result.skipped} record{result.skipped !== 1 ? 's' : ''} skipped (already exist)</span>
            {result.errors?.length > 0 && (
              <button
                onClick={() => setShowErrs(v => !v)}
                className="text-destructive flex items-center gap-1"
              >
                {result.errors.length} error{result.errors.length > 1 ? 's' : ''}
                {showErrs ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
              </button>
            )}
          </div>
          {showErrs && result.errors?.length > 0 && (
            <div className="space-y-1.5 max-h-40 overflow-y-auto">
              {result.errors.map((e, i) => (
                <div key={i} className="text-xs bg-muted rounded-lg p-2 font-mono">
                  <span className="font-bold capitalize">[{e.type}]</span>{' '}
                  {e.label} — {e.message}
                </div>
              ))}
            </div>
          )}
          <Button className="w-full gap-2" onClick={() => navigate('/')}>
            Go to Dashboard <ArrowRight className="w-4 h-4" />
          </Button>
        </motion.div>
      )}

      {state !== 'done' && (
        <Button
          className="w-full gap-2"
          onClick={handleImport}
          disabled={!preview || state === 'loading'}
        >
          {state === 'loading'
            ? <><Loader2 className="w-4 h-4 animate-spin" /> Importing…</>
            : <><Upload className="w-4 h-4" /> Import into database</>}
        </Button>
      )}
    </div>
  );
}

// ── Page shell ────────────────────────────────────────────────────────────────

export default function ImportExport() {
  const [tab, setTab] = useState('export');

  return (
    <div className="max-w-xl mx-auto space-y-6 py-4">

      {/* Header */}
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
          <Database className="w-5 h-5 text-primary" />
        </div>
        <div>
          <h1 className="text-2xl font-display font-bold">Import / Export</h1>
          <p className="text-sm text-muted-foreground">Back up or restore your MindForge data</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-muted/50 p-1 rounded-xl">
        {[
          { id: 'export', label: 'Export', icon: Download },
          { id: 'import', label: 'Import', icon: Upload },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={cn(
              'flex-1 flex items-center justify-center gap-2 py-2 px-4 rounded-lg text-sm font-medium transition-all',
              tab === id
                ? 'bg-background shadow-sm text-foreground'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <Icon className="w-4 h-4" />
            {label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      <div className="bg-card border border-border/50 rounded-2xl p-6">
        <AnimatePresence mode="wait">
          <motion.div
            key={tab}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.15 }}
          >
            {tab === 'export' ? <ExportTab /> : <ImportTab />}
          </motion.div>
        </AnimatePresence>
      </div>

    </div>
  );
}
