import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import {
  BookOpen, Target, Dices, Shuffle, AlertCircle, CheckCircle2,
  Play, ChevronDown, Check, Layers,
} from 'lucide-react';
import { getDueCards } from '@/lib/spacedRepetition';

/**
 * StudySetupModal
 *
 * Props
 * ─────
 * open          boolean
 * onOpenChange  (open: boolean) => void
 * deck          Deck | null   — when set, locks scope to that deck only
 * allDecks      Deck[]        — full deck list (needed for picker when deck=null)
 * allCards      Card[]        — full card list (needed for cross-deck counts)
 * dueCount      number        — pre-computed due count (for single-deck context)
 *
 * Scope rules
 * ───────────
 * Single-deck  (deck != null)  → deck picker is hidden; scope is always that deck
 * Multi-deck   (deck == null)  → deck picker is shown; user selects 1-N decks
 *
 * URL output
 * ──────────
 * /study?mode=due&decks=id1,id2,id3
 * /study?mode=random&count=20&decks=id1
 * (single-deck shorthand kept for back-compat: &deck=id still works in Study.jsx)
 */

const MODES = [
  {
    id: 'due',
    label: 'Due for review',
    description: 'Only cards scheduled for today by the spaced-repetition algorithm.',
    icon: Target,
    activeClass: 'border-primary/60 bg-primary/5 text-primary',
  },
  {
    id: 'random',
    label: 'Random selection',
    description: 'You choose how many cards; the app picks them at random.',
    icon: Dices,
    activeClass: 'border-amber-500/60 bg-amber-500/5 text-amber-600',
  },
  {
    id: 'all',
    label: 'Shuffle all',
    description: 'Every card from selected deck(s), in a random order.',
    icon: Shuffle,
    activeClass: 'border-emerald-500/60 bg-emerald-500/5 text-emerald-600',
  },
];

const PRESET_SIZES = [10, 20, 50];

// ── Small sub-components ────────────────────────────────────────────────────

function DeckPickerItem({ deck, cards, selected, onToggle }) {
  const deckCards = cards.filter((c) => c.deck_id === deck.id);
  const due = getDueCards(deckCards).length;

  return (
    <button
      type="button"
      onClick={() => onToggle(deck.id)}
      className={cn(
        'w-full flex items-center gap-3 px-3 py-2.5 rounded-xl border text-left transition-all duration-150',
        selected
          ? 'border-primary/50 bg-primary/5'
          : 'border-border/50 bg-card hover:border-border hover:bg-muted/40'
      )}
    >
      {/* Checkbox */}
      <div className={cn(
        'w-4.5 h-4.5 rounded flex items-center justify-center border shrink-0 transition-colors',
        selected ? 'bg-primary border-primary' : 'border-border bg-background'
      )}
        style={{ width: 18, height: 18 }}
      >
        {selected && <Check className="w-3 h-3 text-primary-foreground" strokeWidth={3} />}
      </div>

      {/* Icon + title */}
      <span className="text-lg leading-none shrink-0">{deck.icon || '📚'}</span>
      <div className="flex-1 min-w-0">
        <p className={cn('text-sm font-medium truncate', selected ? 'text-primary' : 'text-foreground')}>
          {deck.title}
        </p>
        <p className="text-xs text-muted-foreground mt-0.5">
          {deckCards.length} cards · {due} due
        </p>
      </div>

      {/* Empty deck warning */}
      {deckCards.length === 0 && (
        <span className="text-xs text-muted-foreground italic shrink-0">empty</span>
      )}
    </button>
  );
}

// ── Main component ──────────────────────────────────────────────────────────

export default function StudySetupModal({
  open,
  onOpenChange,
  deck,         // non-null = locked to this single deck
  allDecks = [],
  allCards = [],
  dueCount = 0,
}) {
  const navigate = useNavigate();
  const isMultiContext = deck == null;  // true = Dashboard, false = DeckDetail

  // ── Local state ───────────────────────────────────────────────────────────
  const [mode, setMode] = useState('due');
  const [customCount, setCustomCount] = useState('');
  const [countError, setCountError] = useState('');
  const [pickerOpen, setPickerOpen] = useState(true);

  // selectedDeckIds: in single-deck context always fixed; in multi-context user-driven
  const [selectedDeckIds, setSelectedDeckIds] = useState(() =>
    deck ? new Set([deck.id]) : new Set(allDecks.map((d) => d.id))
  );

  // Reset state when modal opens/closes
  React.useEffect(() => {
    if (open) {
      setMode('due');
      setCustomCount('');
      setCountError('');
      setPickerOpen(true);
      setSelectedDeckIds(
        deck ? new Set([deck.id]) : new Set(allDecks.map((d) => d.id))
      );
    }
  }, [open, deck, allDecks]);

  // ── Derived values ────────────────────────────────────────────────────────
  const scopedCards = useMemo(
    () => allCards.filter((c) => selectedDeckIds.has(c.deck_id)),
    [allCards, selectedDeckIds]
  );

  const scopedDue = useMemo(
    () => getDueCards(scopedCards).length,
    [scopedCards]
  );

  const totalCards = scopedCards.length;
  const hasSelection = selectedDeckIds.size > 0;
  const allSelected = allDecks.length > 0 && selectedDeckIds.size === allDecks.length;
  const someSelected = selectedDeckIds.size > 0 && !allSelected;

  // ── Helpers ───────────────────────────────────────────────────────────────
  const parseCount = () => {
    const n = parseInt(customCount, 10);
    return isNaN(n) ? 0 : n;
  };

  const toggleDeck = (id) => {
    setSelectedDeckIds((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
    setCountError('');
    setCustomCount('');
  };

  const toggleAll = () => {
    setSelectedDeckIds(
      allSelected ? new Set() : new Set(allDecks.map((d) => d.id))
    );
    setCountError('');
    setCustomCount('');
  };

  const setPreset = (n) => {
    const capped = Math.min(n, totalCards);
    setCustomCount(String(capped));
    setCountError('');
  };

  const handleCountChange = (e) => {
    const raw = e.target.value.replace(/[^0-9]/g, '');
    setCountError('');
    if (raw && parseInt(raw, 10) > totalCards) {
      setCustomCount(String(totalCards));
      setCountError(`Only ${totalCards} cards available — capped at max.`);
    } else {
      setCustomCount(raw);
    }
  };

  // ── Validation + navigation ───────────────────────────────────────────────
  const validateAndStart = () => {
    if (!hasSelection) {
      setCountError('Select at least one deck to continue.');
      return;
    }
    if (totalCards === 0) {
      setCountError('The selected deck(s) have no cards yet.');
      return;
    }
    if (mode === 'random') {
      const n = parseCount();
      if (!n || n < 1) {
        setCountError('Please enter how many cards to study.');
        return;
      }
      if (n > totalCards) {
        setCountError(`Only ${totalCards} cards available. Enter ${totalCards} or fewer.`);
        return;
      }
    }
    if (mode === 'due' && scopedDue === 0) {
      setCountError('No cards are due in the selected deck(s) right now.');
      return;
    }

    setCountError('');
    const params = new URLSearchParams({ mode });
    // Encode selected deck IDs as comma-separated list
    params.set('decks', [...selectedDeckIds].join(','));
    if (mode === 'random') params.set('count', String(parseCount()));
    navigate(`/study?${params.toString()}`);
  };

  const getStartLabel = () => {
    if (!hasSelection || totalCards === 0) return 'Select a deck first';
    if (mode === 'due') {
      return scopedDue > 0
        ? `Study ${scopedDue} due card${scopedDue !== 1 ? 's' : ''}`
        : 'No cards due';
    }
    if (mode === 'all') return `Shuffle ${totalCards} card${totalCards !== 1 ? 's' : ''}`;
    const n = parseCount();
    return n > 0 ? `Study ${n} random card${n !== 1 ? 's' : ''}` : 'Study random cards';
  };

  const canStart =
    hasSelection &&
    totalCards > 0 &&
    (
      (mode === 'due' && scopedDue > 0) ||
      (mode === 'all') ||
      (mode === 'random' && parseCount() > 0 && parseCount() <= totalCards)
    );

  // ── Scope label shown in the stats strip ─────────────────────────────────
  const scopeLabel = isMultiContext
    ? selectedDeckIds.size === 0
      ? 'no decks selected'
      : allSelected
        ? 'all decks'
        : `${selectedDeckIds.size} deck${selectedDeckIds.size !== 1 ? 's' : ''} selected`
    : deck.title;

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-xl font-display">
            {isMultiContext ? 'Study Session' : `Study — ${deck.title}`}
          </DialogTitle>
          <DialogDescription>
            {isMultiContext
              ? 'Select decks, choose a mode, and start studying.'
              : 'Choose how you want to study this deck.'}
          </DialogDescription>
        </DialogHeader>

        {/* ── Deck picker (multi-context only) ─────────────────────────────── */}
        {isMultiContext && (
          <div className="space-y-2">
            {/* Picker toggle header */}
            <button
              type="button"
              onClick={() => setPickerOpen((v) => !v)}
              className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-muted/60 hover:bg-muted transition-colors"
            >
              <span className="flex items-center gap-2 text-sm font-medium">
                <Layers className="w-4 h-4 text-muted-foreground" />
                Decks
                <span className={cn(
                  'text-xs px-2 py-0.5 rounded-full font-normal',
                  selectedDeckIds.size === 0
                    ? 'bg-destructive/10 text-destructive'
                    : 'bg-primary/10 text-primary'
                )}>
                  {scopeLabel}
                </span>
              </span>
              <ChevronDown className={cn(
                'w-4 h-4 text-muted-foreground transition-transform duration-200',
                pickerOpen && 'rotate-180'
              )} />
            </button>

            <AnimatePresence initial={false}>
              {pickerOpen && (
                <motion.div
                  key="picker"
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  className="overflow-hidden"
                >
                  <div className="space-y-1.5 pt-1">
                    {/* Select all toggle */}
                    <button
                      type="button"
                      onClick={toggleAll}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors"
                    >
                      <div
                        className={cn(
                          'rounded border flex items-center justify-center transition-colors shrink-0',
                          allSelected
                            ? 'bg-primary border-primary'
                            : someSelected
                              ? 'bg-primary/30 border-primary/50'
                              : 'border-border bg-background'
                        )}
                        style={{ width: 18, height: 18 }}
                      >
                        {(allSelected || someSelected) && (
                          <Check className="w-3 h-3 text-primary-foreground" strokeWidth={3} />
                        )}
                      </div>
                      {allSelected ? 'Deselect all' : 'Select all decks'}
                    </button>

                    <div className="h-px bg-border/60" />

                    {/* Deck list */}
                    {allDecks.length === 0 ? (
                      <p className="text-xs text-muted-foreground text-center py-4">
                        No decks yet — create one first.
                      </p>
                    ) : (
                      <div className="space-y-1 max-h-52 overflow-y-auto pr-1">
                        {allDecks.map((d) => (
                          <DeckPickerItem
                            key={d.id}
                            deck={d}
                            cards={allCards}
                            selected={selectedDeckIds.has(d.id)}
                            onToggle={toggleDeck}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}

        {/* ── Stats strip ──────────────────────────────────────────────────── */}
        <div className="flex items-center gap-3 text-xs text-muted-foreground bg-muted/60 rounded-xl px-4 py-2.5">
          <span className="flex items-center gap-1.5">
            <BookOpen className="w-3.5 h-3.5" />
            {totalCards} card{totalCards !== 1 ? 's' : ''}{' '}
            {isMultiContext ? 'in selection' : 'in deck'}
          </span>
          <span className="w-px h-3 bg-border" />
          <span className="flex items-center gap-1.5 text-accent font-medium">
            <Target className="w-3.5 h-3.5" />
            {scopedDue} due today
          </span>
        </div>

        {/* ── Mode selector ─────────────────────────────────────────────────── */}
        <div className="space-y-2">
          {MODES.map((m, i) => (
            <motion.button
              key={m.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
              type="button"
              onClick={() => { setMode(m.id); setCountError(''); }}
              className={cn(
                'w-full text-left p-3.5 rounded-xl border-2 transition-all duration-150',
                mode === m.id
                  ? m.activeClass
                  : 'border-border/50 bg-card hover:border-border hover:bg-muted/30'
              )}
            >
              <div className="flex items-start gap-3">
                <div className={cn(
                  'w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5',
                  mode === m.id ? 'bg-current/10' : 'bg-muted'
                )}>
                  <m.icon className={cn(
                    'w-4 h-4',
                    mode === m.id ? 'text-inherit' : 'text-muted-foreground'
                  )} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className={cn(
                    'text-sm font-semibold',
                    mode === m.id ? 'text-inherit' : 'text-foreground'
                  )}>
                    {m.label}
                  </p>
                  <p className={cn(
                    'text-xs mt-0.5',
                    mode === m.id ? 'opacity-80' : 'text-muted-foreground'
                  )}>
                    {m.description}
                  </p>
                </div>
                {mode === m.id && (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-1 text-inherit" />
                )}
              </div>
            </motion.button>
          ))}
        </div>

        {/* ── Random card count configurator ───────────────────────────────── */}
        <AnimatePresence>
          {mode === 'random' && (
            <motion.div
              key="random-config"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2 }}
              className="space-y-3 overflow-hidden"
            >
              <div className="h-px bg-border" />
              <Label className="text-xs uppercase tracking-wider text-muted-foreground font-semibold">
                Number of cards
              </Label>

              <div className="flex items-center gap-2">
                {PRESET_SIZES.map((n) => {
                  const capped = Math.min(n, totalCards);
                  const active = parseInt(customCount, 10) === capped && capped > 0;
                  return (
                    <button
                      key={n}
                      type="button"
                      disabled={totalCards === 0}
                      onClick={() => setPreset(n)}
                      className={cn(
                        'flex-1 h-9 rounded-lg text-sm font-medium border transition-colors',
                        active
                          ? 'bg-amber-500/15 border-amber-500/60 text-amber-600'
                          : 'bg-card border-border hover:bg-muted text-foreground',
                        totalCards === 0 && 'opacity-40 cursor-not-allowed'
                      )}
                    >
                      {capped}
                    </button>
                  );
                })}
                <span className="text-muted-foreground text-xs px-1">or</span>
                <Input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  placeholder={totalCards > 0 ? `1–${totalCards}` : '0'}
                  value={customCount}
                  onChange={handleCountChange}
                  disabled={totalCards === 0}
                  className={cn(
                    'flex-1 h-9 text-center bg-card',
                    countError && 'border-destructive focus-visible:ring-destructive'
                  )}
                />
              </div>

              {/* Fraction progress bar */}
              {parseCount() > 0 && totalCards > 0 && !countError && (
                <div className="space-y-1">
                  <div className="h-1.5 bg-muted rounded-full overflow-hidden">
                    <motion.div
                      className="h-full bg-amber-500 rounded-full"
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.min((parseCount() / totalCards) * 100, 100)}%` }}
                      transition={{ duration: 0.25 }}
                    />
                  </div>
                  <p className="text-xs text-muted-foreground text-right">
                    {parseCount()} of {totalCards} cards ({Math.round((parseCount() / totalCards) * 100)}%)
                  </p>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── Validation error ─────────────────────────────────────────────── */}
        <AnimatePresence>
          {countError && (
            <motion.p
              key="error"
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="flex items-start gap-1.5 text-xs text-destructive"
            >
              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              {countError}
            </motion.p>
          )}
        </AnimatePresence>

        {/* ── Actions ──────────────────────────────────────────────────────── */}
        <div className="flex gap-3 pt-1">
          <Button variant="outline" className="flex-1" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button className="flex-1 gap-2" disabled={!canStart} onClick={validateAndStart}>
            <Play className="w-4 h-4" />
            {getStartLabel()}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
