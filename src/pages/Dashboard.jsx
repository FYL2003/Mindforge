import React, { useState } from 'react';
import { db } from '@/lib/db';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { BookOpen, Flame, Target, TrendingUp, ArrowRight, Clock, Sparkles } from 'lucide-react';
import DeckCard from '@/components/deck/DeckCard';
import StreakCalendar from '@/components/progress/StreakCalendar';
import StudySetupModal from '@/components/study/StudySetupModal';
import { getDueCards, getCardStatus } from '@/lib/spacedRepetition';

export default function Dashboard() {
  const [showStudyModal, setShowStudyModal] = useState(false);

  const { data: decks = [] } = useQuery({
    queryKey: ['decks'],
    queryFn: () => db.Deck.list('-created_date'),
  });
  const { data: cards = [] } = useQuery({
    queryKey: ['cards'],
    queryFn: () => db.Flashcard.list('-created_date', 500),
  });
  const { data: sessions = [] } = useQuery({
    queryKey: ['sessions'],
    queryFn: () => db.StudySession.list('-created_date', 100),
  });

  const totalDue = getDueCards(cards).length;
  const totalLearned = cards.filter((c) => getCardStatus(c) === 'learned').length;

  const todayCards = sessions
    .filter((s) => {
      const d = new Date(s.session_date || s.created_date);
      return d.toDateString() === new Date().toDateString();
    })
    .reduce((sum, s) => sum + (s.cards_studied || 0), 0);

  const getStreak = () => {
    let streak = 0;
    const today = new Date();
    for (let i = 0; i < 365; i++) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      const hasSession = sessions.some((s) => {
        const sd = new Date(s.session_date || s.created_date);
        return sd.toDateString() === d.toDateString();
      });
      if (hasSession) streak++;
      else if (i > 0) break;
    }
    return streak;
  };

  const deckStats = (deckId) => {
    const deckCards = cards.filter((c) => c.deck_id === deckId);
    return {
      total: deckCards.length,
      due: getDueCards(deckCards).length,
      learned: deckCards.filter((c) => getCardStatus(c) === 'learned').length,
    };
  };

  const stats = [
    { label: 'Cards Due', value: totalDue, icon: Clock, color: 'text-accent' },
    { label: 'Today Studied', value: todayCards, icon: Target, color: 'text-emerald-500' },
    { label: 'Mastered', value: totalLearned, icon: TrendingUp, color: 'text-primary' },
    { label: 'Day Streak', value: getStreak(), icon: Flame, color: 'text-orange-500' },
  ];

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-display font-bold tracking-tight">Dashboard</h1>
          <p className="text-muted-foreground mt-1">Your learning journey at a glance</p>
        </div>
        {cards.length > 0 && (
          <button
            onClick={() => setShowStudyModal(true)}
            className="flex items-center gap-2 px-5 py-2.5 bg-primary text-primary-foreground rounded-xl font-medium hover:bg-primary/90 transition-colors shadow-lg shadow-primary/20"
          >
            <Sparkles className="w-4 h-4" />
            Study Now{totalDue > 0 ? ` (${totalDue} due)` : ''}
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((stat, i) => (
          <motion.div
            key={stat.label}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.08 }}
            className="bg-card rounded-2xl border border-border/50 p-5"
          >
            <div className="flex items-center justify-between mb-3">
              <stat.icon className={`w-5 h-5 ${stat.color}`} />
            </div>
            <p className="text-3xl font-display font-bold">{stat.value}</p>
            <p className="text-sm text-muted-foreground mt-0.5">{stat.label}</p>
          </motion.div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-card rounded-2xl border border-border/50 p-6">
          <h2 className="font-heading font-semibold mb-4">Study Activity</h2>
          <StreakCalendar sessions={sessions} />
        </div>

        <div className="lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-heading font-semibold">Your Decks</h2>
            <Link to="/decks" className="text-sm text-primary font-medium flex items-center gap-1 hover:underline">
              View all <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          {decks.length === 0 ? (
            <div className="bg-card rounded-2xl border border-dashed border-border p-12 text-center">
              <BookOpen className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
              <p className="text-muted-foreground mb-4">No decks yet. Create your first deck to start studying!</p>
              <Link
                to="/decks/new"
                className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-medium hover:bg-primary/90 transition-colors"
              >
                Create Deck
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {decks.slice(0, 4).map((deck, i) => (
                <DeckCard key={deck.id} deck={deck} stats={deckStats(deck.id)} index={i} />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* All-decks study modal — deck=null triggers the multi-deck picker */}
      <StudySetupModal
        open={showStudyModal}
        onOpenChange={setShowStudyModal}
        deck={null}
        allDecks={decks}
        allCards={cards}
        dueCount={totalDue}
      />
    </div>
  );
}
