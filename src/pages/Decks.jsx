import React from 'react';
import { db } from '@/lib/db';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Plus, Search, BookOpen } from 'lucide-react';
import { Input } from '@/components/ui/input';
import DeckCard from '@/components/deck/DeckCard';
import { getDueCards, getCardStatus } from '@/lib/spacedRepetition';

export default function Decks() {
  const [search, setSearch] = React.useState('');

  const { data: decks = [] } = useQuery({
    queryKey: ['decks'],
    queryFn: () => db.Deck.list('-created_date'),
  });
  const { data: cards = [] } = useQuery({
    queryKey: ['cards'],
    queryFn: () => db.Flashcard.list('-created_date', 500),
  });

  const filtered = decks.filter((d) =>
    d.title.toLowerCase().includes(search.toLowerCase())
  );

  const deckStats = (deckId) => {
    const deckCards = cards.filter((c) => c.deck_id === deckId);
    return {
      total: deckCards.length,
      due: getDueCards(deckCards).length,
      learned: deckCards.filter((c) => getCardStatus(c) === 'learned').length,
    };
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-display font-bold tracking-tight">Decks</h1>
        <Link
          to="/decks/new"
          className="flex items-center gap-2 px-4 py-2.5 bg-primary text-primary-foreground rounded-xl text-sm font-medium hover:bg-primary/90 transition-colors"
        >
          <Plus className="w-4 h-4" />
          New Deck
        </Link>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <Input
          placeholder="Search decks..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-10 h-11 bg-card"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="text-center py-16">
          <BookOpen className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
          <p className="text-lg text-muted-foreground">
            {search ? 'No decks found' : 'Create your first deck'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((deck, i) => (
            <DeckCard key={deck.id} deck={deck} stats={deckStats(deck.id)} index={i} />
          ))}
        </div>
      )}
    </div>
  );
}
