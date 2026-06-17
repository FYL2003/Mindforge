import React, { useState, useEffect, useMemo, useRef } from 'react';
import { db } from '@/lib/db';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, Trophy, Clock, Target, Sparkles, RefreshCw, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import FlashcardViewer from '@/components/study/FlashcardViewer';
import QualityButtons from '@/components/study/QualityButtons';
import { getDueCards, calculateNextReview } from '@/lib/spacedRepetition';
import { shuffleArray, pickRandom } from '@/lib/shuffle';
import { cn } from '@/lib/utils';

/**
 * Build the study queue from all available cards for this session.
 *
 *  mode=due     → only cards due via SM-2
 *  mode=all     → every card, Fisher-Yates shuffled
 *  mode=random  → `count` random unique cards, Fisher-Yates shuffled
 *
 * Cards are already pre-filtered to the selected deck(s) by the caller.
 */
function buildQueue(cards, mode, count) {
  switch (mode) {
    case 'all':
      return shuffleArray(cards);
    case 'random': {
      const n = parseInt(count, 10);
      return isNaN(n) || n <= 0 ? shuffleArray(cards) : pickRandom(cards, n);
    }
    case 'due':
    default:
      return getDueCards(cards);
  }
}

const modeLabels = {
  due: 'Due for review',
  all: 'Shuffle all',
  random: 'Random selection',
};

const modeBadgeClass = {
  due: 'bg-primary/10 text-primary',
  all: 'bg-emerald-500/10 text-emerald-600',
  random: 'bg-amber-500/10 text-amber-600',
};

export default function Study() {
  const { search } = useLocation();
  const urlParams = useMemo(() => new URLSearchParams(search), [search]);

  const deckIds = useMemo(() => {
    // Support both legacy ?deck=ID and new ?decks=ID1,ID2,ID3
    const deckIdLegacy = urlParams.get('deck');
    const decksParam = urlParams.get('decks');
    return decksParam
      ? decksParam.split(',').filter(Boolean)
      : deckIdLegacy
        ? [deckIdLegacy]
        : [];              // empty = all decks
  }, [urlParams]);

  const selectedDeckIdsKey = deckIds.join(',');
  const selectedDeckIdSet = useMemo(
    () => new Set(selectedDeckIdsKey ? selectedDeckIdsKey.split(',') : []),
    [selectedDeckIdsKey]
  );
  const mode = urlParams.get('mode') || 'due';
  const count = urlParams.get('count');
  const isSingleDeck = deckIds.length === 1;

  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const startTime = useRef(Date.now());

  const [queue, setQueue] = useState(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [sessionStats, setSessionStats] = useState({ studied: 0, correct: 0 });
  const [isComplete, setIsComplete] = useState(false);
  const [isFlipped, setIsFlipped] = useState(false);

  // ── Fetch all cards then filter to selected decks client-side ─────────────
  // This is efficient because localStorage reads are synchronous and cheap.
  // Fetching all cards once avoids N sequential async calls for N decks.
  const { data: allCards = [], isLoading } = useQuery({
    queryKey: ['cards-study-all'],
    queryFn: () => db.Flashcard.list('-created_date', 5000),
  });

  // Filter to selected decks (empty deckIds = all decks)
  const scopedCards = useMemo(
    () => deckIds.length > 0
      ? allCards.filter((c) => selectedDeckIdSet.has(c.deck_id))
      : allCards,
    [allCards, selectedDeckIdSet, deckIds.length]
  );

  // For the session header: fetch deck name (single-deck only)
  const { data: singleDeck } = useQuery({
    queryKey: ['deck-study', deckIds[0]],
    queryFn: () => db.Deck.get(deckIds[0]),
    enabled: isSingleDeck && Boolean(deckIds[0]),
  });

  // For multi-deck header: fetch deck names
  const { data: allDecks = [] } = useQuery({
    queryKey: ['decks'],
    queryFn: () => db.Deck.list('-created_date'),
    enabled: !isSingleDeck && deckIds.length > 1,
  });

  // Compute session header label
  const sessionLabel = isSingleDeck
    ? (singleDeck?.title || 'Loading…')
    : deckIds.length === 0
      ? 'All Decks'
      : `${deckIds.length} Decks`;

  // ── Rebuild queue whenever the selected deck scope changes ────────────────
  useEffect(() => {
    if (isLoading) return;

    startTime.current = Date.now();
    setCurrentIndex(0);
    setSessionStats({ studied: 0, correct: 0 });
    setIsComplete(false);
    setIsFlipped(false);
    const q = buildQueue(scopedCards, mode, count);
    setQueue(q);
    if (q.length === 0) setIsComplete(true);
  }, [isLoading, scopedCards, mode, count, selectedDeckIdsKey]);

  // ── Mutations ─────────────────────────────────────────────────────────────
  const updateCard = useMutation({
    mutationFn: ({ cardId, data }) => db.Flashcard.update(cardId, data),
  });

  const saveSession = useMutation({
    mutationFn: (data) => db.StudySession.create(data),
  });

  // ── Rating handler ────────────────────────────────────────────────────────
  const handleRate = async (quality) => {
    if (!queue || !isFlipped) return;   // can't rate before seeing the answer
    const card = queue[currentIndex];
    const updates = calculateNextReview(card, quality);
    await updateCard.mutateAsync({ cardId: card.id, data: updates });

    const newStats = {
      studied: sessionStats.studied + 1,
      correct: sessionStats.correct + (quality >= 3 ? 1 : 0),
    };
    setSessionStats(newStats);

    if (currentIndex + 1 >= queue.length) {
      const duration = Math.round((Date.now() - startTime.current) / 1000);
      await saveSession.mutateAsync({
        deck_id: isSingleDeck ? deckIds[0] : 'multi',
        deck_ids: deckIds,
        mode,
        cards_studied: newStats.studied,
        correct_answers: newStats.correct,
        duration_seconds: duration,
        session_date: new Date().toISOString().split('T')[0],
      });
      setIsComplete(true);
    } else {
      setIsFlipped(false);
      setCurrentIndex((i) => i + 1);
    }
  };

  // ── Reshuffle ─────────────────────────────────────────────────────────────
  const handleReshuffle = () => {
    startTime.current = Date.now();
    setCurrentIndex(0);
    setSessionStats({ studied: 0, correct: 0 });
    setIsComplete(false);
    setIsFlipped(false);
    const q = buildQueue(scopedCards, mode, count);
    setQueue(q);
    if (q.length === 0) setIsComplete(true);
  };

  // ── Keyboard: Space/Enter flips; 1-4 rate Again/Hard/Good/Easy once flipped ─
  useEffect(() => {
    if (isComplete || isLoading || queue === null) return;
    const qualityByKey = { '1': 0, '2': 1, '3': 3, '4': 5 };
    const onKey = (e) => {
      if (e.target.matches?.('input, textarea')) return;
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        setIsFlipped((f) => !f);
      } else if (isFlipped && e.key in qualityByKey) {
        e.preventDefault();
        handleRate(qualityByKey[e.key]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isComplete, isLoading, queue, isFlipped, currentIndex, sessionStats]);

  // ── Loading ───────────────────────────────────────────────────────────────
  if (isLoading || queue === null) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="w-8 h-8 border-4 border-muted border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  // ── Completion screen ─────────────────────────────────────────────────────
  if (isComplete) {
    const pct =
      sessionStats.studied > 0
        ? Math.round((sessionStats.correct / sessionStats.studied) * 100)
        : 0;
    const duration = Math.round((Date.now() - startTime.current) / 1000);
    const minutes = Math.floor(duration / 60);
    const seconds = duration % 60;
    const canReshuffle = mode === 'random' || mode === 'all';

    return (
      <div className="max-w-md mx-auto text-center py-12 space-y-8">
        <motion.div
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ type: 'spring', bounce: 0.5 }}
        >
          <div className="w-20 h-20 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-4">
            <Trophy className="w-10 h-10 text-primary" />
          </div>
          <Badge className={cn('text-xs', modeBadgeClass[mode])}>
            {modeLabels[mode]}
          </Badge>
        </motion.div>

        <div>
          <h2 className="text-2xl font-display font-bold mb-2">
            {sessionStats.studied === 0 ? 'Nothing to study!' : 'Session complete!'}
          </h2>
          <p className="text-muted-foreground">
            {sessionStats.studied === 0
              ? mode === 'due'
                ? 'No cards are due in the selected deck(s) right now.'
                : 'No cards found in the selected deck(s).'
              : 'Great work! Keep up the momentum.'}
          </p>
        </div>

        {sessionStats.studied > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="grid grid-cols-3 gap-4"
          >
            <div className="bg-card rounded-xl border border-border/50 p-4">
              <Target className="w-5 h-5 text-primary mx-auto mb-2" />
              <p className="text-2xl font-bold font-display">{sessionStats.studied}</p>
              <p className="text-xs text-muted-foreground">Cards studied</p>
            </div>
            <div className="bg-card rounded-xl border border-border/50 p-4">
              <Sparkles className="w-5 h-5 text-emerald-500 mx-auto mb-2" />
              <p className="text-2xl font-bold font-display">{pct}%</p>
              <p className="text-xs text-muted-foreground">Accuracy</p>
            </div>
            <div className="bg-card rounded-xl border border-border/50 p-4">
              <Clock className="w-5 h-5 text-accent mx-auto mb-2" />
              <p className="text-2xl font-bold font-display">
                {minutes}:{String(seconds).padStart(2, '0')}
              </p>
              <p className="text-xs text-muted-foreground">Time</p>
            </div>
          </motion.div>
        )}

        <div className="flex gap-3 justify-center flex-wrap">
          <Button variant="outline" onClick={() => navigate('/')}>Dashboard</Button>
          {isSingleDeck && (
            <Button variant="outline" onClick={() => navigate(`/decks/${deckIds[0]}`)}>
              Back to deck
            </Button>
          )}
          {canReshuffle && scopedCards.length > 0 && (
            <Button onClick={handleReshuffle} className="gap-2">
              <RefreshCw className="w-4 h-4" />
              Reshuffle
            </Button>
          )}
        </div>
      </div>
    );
  }

  // ── Active session ────────────────────────────────────────────────────────
  const currentCard = queue[currentIndex];
  if (!currentCard) return null;
  const progress = queue.length > 0 ? (currentIndex / queue.length) * 100 : 0;
  const backTo = isSingleDeck ? `/decks/${deckIds[0]}` : '/';

  return (
    <div className="max-w-lg mx-auto space-y-6">
      {/* Top bar */}
      <div className="flex items-center justify-between">
        <Link to={backTo} className="p-2 hover:bg-muted rounded-lg transition-colors">
          <ArrowLeft className="w-5 h-5" />
        </Link>

        <div className="text-center space-y-0.5">
          <p className="text-sm font-medium text-foreground truncate max-w-[180px]">
            {sessionLabel}
          </p>
          <div className="flex items-center justify-center gap-2">
            <Badge className={cn('text-[10px] py-0', modeBadgeClass[mode])}>
              {modeLabels[mode]}
            </Badge>
            <span className="text-xs text-muted-foreground">
              {currentIndex + 1} / {queue.length}
            </span>
          </div>
        </div>

        {(mode === 'random' || mode === 'all') ? (
          <button
            onClick={handleReshuffle}
            title="Reshuffle and restart"
            className="p-2 hover:bg-muted rounded-lg transition-colors text-muted-foreground hover:text-foreground"
          >
            <RotateCcw className="w-5 h-5" />
          </button>
        ) : (
          <div className="w-9" />
        )}
      </div>

      {/* Progress */}
      <Progress value={progress} className="h-1.5" />

      {/* Card viewer */}
      <AnimatePresence mode="wait">
        <motion.div
          key={currentCard.id + '-' + currentIndex}
          initial={{ opacity: 0, x: 50 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -50 }}
          transition={{ duration: 0.25 }}
        >
          <FlashcardViewer
            card={currentCard}
            isFlipped={isFlipped}
            onToggle={() => setIsFlipped((f) => !f)}
          />
        </motion.div>
      </AnimatePresence>

      {/* Rating — disabled until the answer is revealed */}
      <div className="pt-2">
        <p className="text-center text-sm text-muted-foreground mb-4">
          {isFlipped
            ? 'How well did you know this?'
            : 'Reveal the answer to rate it'}
          <span className="hidden sm:inline"> · Space to flip, 1–4 to rate</span>
        </p>
        <QualityButtons onRate={handleRate} disabled={updateCard.isPending || !isFlipped} />
      </div>
    </div>
  );
}
