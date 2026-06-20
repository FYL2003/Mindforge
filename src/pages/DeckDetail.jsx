import React, { useMemo, useState } from 'react';
import { db } from '@/lib/db';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'sonner';
import {
  ArrowLeft, Plus, Play, Trash2, Pencil,
  MoreVertical, Layers, ChevronDown, Search, ListPlus,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import CardForm from '@/components/cards/CardForm';
import BulkCardForm from '@/components/cards/BulkCardForm';
import CreateDeckForm from '@/components/deck/CreateDeckForm';
import MarkdownContent from '@/components/MarkdownContent';
import StudySetupModal from '@/components/study/StudySetupModal';
import { getDueCards, getCardStatus } from '@/lib/spacedRepetition';
import { cn } from '@/lib/utils';

const statusColors = {
  new: 'bg-secondary text-secondary-foreground',
  due: 'bg-accent/15 text-accent',
  learned: 'bg-emerald-500/15 text-emerald-600',
};

// ── Collapsible back-side panel ───────────────────────────────────────────────
function CardBackPanel({ card }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-2">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
      >
        <ChevronDown className={cn('w-3.5 h-3.5 transition-transform duration-200', open && 'rotate-180')} />
        {open ? 'Hide answer' : 'Show answer'}
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            key="back-panel"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="mt-2 p-3 rounded-lg bg-primary/5 border border-primary/15">
              {card.back_image_url && (
                <img src={card.back_image_url} alt="" className="max-h-32 rounded-lg mb-2 object-contain" />
              )}
              <MarkdownContent content={card.back_text} className="text-sm" />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function DeckDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [editingCard, setEditingCard] = useState(null);
  const [showStudyModal, setShowStudyModal] = useState(false);
  const [showEditDeck, setShowEditDeck] = useState(false);
  const [showBulkAdd, setShowBulkAdd] = useState(false);
  // { title, description, onConfirm } when a destructive action awaits confirmation
  const [confirm, setConfirm] = useState(null);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // all | new | due | learned

  const { data: deck } = useQuery({
    queryKey: ['deck', id],
    queryFn: () => db.Deck.get(id),
    enabled: Boolean(id),
  });

  const { data: fetchedCards = [] } = useQuery({
    queryKey: ['cards', id],
    queryFn: () => db.Flashcard.filter({ deck_id: id }),
    enabled: Boolean(id),
    select: (data) => data.filter((card) => card.deck_id === id),
  });

  const cards = useMemo(
    () => fetchedCards.filter((card) => card.deck_id === id),
    [fetchedCards, id]
  );

  const existingFronts = useMemo(
    () => new Set(cards.map((c) => (c.front_text || '').trim().toLowerCase())),
    [cards]
  );

  const closeModal = () => {
    setShowForm(false);
    setTimeout(() => setEditingCard(null), 200);
  };

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['cards', id] });
    queryClient.invalidateQueries({ queryKey: ['cards'] });
  };

  // Re-create a deleted card (strip generated fields; adapters also strip on write).
  const restoreCard = ({ id: _id, created_date, updated_date, ...rest }) =>
    db.Flashcard.create(rest).then(invalidate);

  const createCard = useMutation({
    mutationFn: (data) => db.Flashcard.create({ ...data, deck_id: id }),
    onSuccess: () => { invalidate(); closeModal(); toast.success('Card added'); },
    onError: (e) => toast.error(`Couldn't add card: ${e.message}`),
  });

  const bulkCreateCards = useMutation({
    mutationFn: async (rows) => {
      for (const row of rows) await db.Flashcard.create({ ...row, deck_id: id });
      return rows.length;
    },
    onSuccess: (count) => {
      invalidate();
      setShowBulkAdd(false);
      toast.success(`${count} card${count !== 1 ? 's' : ''} added`);
    },
    onError: (e) => toast.error(`Bulk add failed: ${e.message}`),
  });

  const updateCard = useMutation({
    mutationFn: ({ cardId, data }) => db.Flashcard.update(cardId, data),
    onSuccess: () => { invalidate(); closeModal(); toast.success('Card updated'); },
    onError: (e) => toast.error(`Couldn't update card: ${e.message}`),
  });

  const deleteCard = useMutation({
    mutationFn: (card) => db.Flashcard.delete(card.id),
    onSuccess: (_data, card) => {
      invalidate();
      toast.success('Card deleted', {
        action: { label: 'Undo', onClick: () => restoreCard(card) },
      });
    },
    onError: (e) => toast.error(`Couldn't delete card: ${e.message}`),
  });

  const updateDeck = useMutation({
    mutationFn: (data) => db.Deck.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['deck', id] });
      queryClient.invalidateQueries({ queryKey: ['decks'] });
      setShowEditDeck(false);
      toast.success('Deck updated');
    },
    onError: (e) => toast.error(`Couldn't update deck: ${e.message}`),
  });

  const deleteDeck = useMutation({
    mutationFn: async () => {
      for (const card of cards) await db.Flashcard.delete(card.id);
      await db.Deck.delete(id);
    },
    onSuccess: () => { toast.success('Deck deleted'); navigate('/decks'); },
    onError: (e) => toast.error(`Couldn't delete deck: ${e.message}`),
  });

  const visibleCards = useMemo(() => {
    const q = query.trim().toLowerCase();
    return cards.filter((c) => {
      if (statusFilter !== 'all' && getCardStatus(c) !== statusFilter) return false;
      if (!q) return true;
      return (
        (c.front_text || '').toLowerCase().includes(q) ||
        (c.back_text || '').toLowerCase().includes(q)
      );
    });
  }, [cards, query, statusFilter]);

  if (!deck) return null;

  const dueCount = getDueCards(cards).length;
  const learnedCount = cards.filter((c) => getCardStatus(c) === 'learned').length;

  const openCreate = () => { setEditingCard(null); setShowForm(true); };
  const openEdit = (card) => { setEditingCard(card); setShowForm(true); };
  const handleFormSubmit = (data) => {
    editingCard
      ? updateCard.mutate({ cardId: editingCard.id, data })
      : createCard.mutate(data);
  };

  return (
    /*
     * Layout: two-row flex column that fills the viewport below the app nav.
     *
     * Row 1 — sticky sub-header  : always visible, z-40 so it sits above cards
     *                              but below the app nav (z-50).
     *                              top-16 = 64px = exact height of the app nav header.
     * Row 2 — scrollable content : flex-1 + overflow-y-auto gives it all remaining
     *                              height and its own scroll container.
     *
     * We use -mx-4 sm:-mx-6 lg:-mx-8 + matching px to counteract the parent
     * <main> padding so the sticky bar runs full-width at the content boundary.
     */
    <div className="flex flex-col" style={{ minHeight: 'calc(100vh - 4rem)' }}>

      {/* ── Sticky sub-header ─────────────────────────────────────────────── */}
      <div className="sticky top-16 z-40 bg-background/95 backdrop-blur-sm border-b border-border/50
                      -mx-4 sm:-mx-6 lg:-mx-8 px-4 sm:px-6 lg:px-8 py-3 space-y-3">

        {/* Title row */}
        <div className="flex items-center justify-between gap-3">
          {/* Left: back + title */}
          <div className="flex items-center gap-2 min-w-0">
            <Link to="/decks" className="p-1.5 hover:bg-muted rounded-lg transition-colors shrink-0">
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <span className="text-xl shrink-0">{deck.icon || '📚'}</span>
            <div className="min-w-0">
              <h1 className="text-lg font-display font-bold leading-tight truncate">
                {deck.title}
              </h1>
              {deck.description && (
                <p className="text-xs text-muted-foreground truncate">{deck.description}</p>
              )}
            </div>
          </div>

          {/* Right: action buttons */}
          <div className="flex items-center gap-2 shrink-0">
            {cards.length > 0 && (
              <button
                onClick={() => setShowStudyModal(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-primary text-primary-foreground
                           rounded-lg text-sm font-medium hover:bg-primary/90 transition-colors"
              >
                <Play className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Study</span>
                {dueCount > 0 && (
                  <span className="bg-primary-foreground/20 text-primary-foreground text-xs
                                   px-1.5 py-0.5 rounded-full leading-none">
                    {dueCount}
                  </span>
                )}
              </button>
            )}

            <Button
              onClick={openCreate}
              variant="outline"
              size="sm"
              className="flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Add Card</span>
            </Button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="icon" className="h-8 w-8">
                  <MoreVertical className="w-4 h-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => setShowBulkAdd(true)}>
                  <ListPlus className="w-4 h-4 mr-2" />
                  Bulk add cards
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setShowEditDeck(true)}>
                  <Pencil className="w-4 h-4 mr-2" />
                  Edit Deck
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => setConfirm({
                    title: 'Delete this deck?',
                    description: `"${deck.title}" and its ${cards.length} card${cards.length !== 1 ? 's' : ''} will be permanently deleted. This can't be undone.`,
                    onConfirm: () => deleteDeck.mutate(),
                  })}
                  className="text-destructive focus:text-destructive"
                >
                  <Trash2 className="w-4 h-4 mr-2" />
                  Delete Deck
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {/* Stats strip */}
        <div className="flex items-center gap-4 text-xs">
          <span className="flex items-center gap-1 text-muted-foreground">
            <Layers className="w-3.5 h-3.5" />
            {cards.length} card{cards.length !== 1 ? 's' : ''}
          </span>
          <Badge className={cn('text-[10px] py-0.5', statusColors.due)}>{dueCount} due</Badge>
          <Badge className={cn('text-[10px] py-0.5', statusColors.learned)}>{learnedCount} learned</Badge>
        </div>

        {/* Search + status filter (only useful once there are cards) */}
        {cards.length > 0 && (
          <div className="flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search cards…"
                className="h-8 pl-8 text-sm"
              />
            </div>
            <div className="flex gap-1 shrink-0">
              {['all', 'new', 'due', 'learned'].map((s) => (
                <button
                  key={s}
                  onClick={() => setStatusFilter(s)}
                  className={cn(
                    'px-2.5 py-1 rounded-md text-xs font-medium capitalize transition-colors',
                    statusFilter === s
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-muted text-muted-foreground hover:text-foreground'
                  )}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* ── Scrollable card list ───────────────────────────────────────────── */}
      <div className="flex-1 py-4 space-y-3">
        {cards.length === 0 ? (
          <div className="text-center py-16">
            <p className="text-muted-foreground mb-4">No cards yet. Add your first card to get started.</p>
            <Button onClick={openCreate} variant="outline" className="gap-2">
              <Plus className="w-4 h-4" /> Add Card
            </Button>
          </div>
        ) : visibleCards.length === 0 ? (
          <div className="text-center py-16">
            <p className="text-muted-foreground mb-4">No cards match your search or filter.</p>
            <Button onClick={() => { setQuery(''); setStatusFilter('all'); }} variant="outline">
              Clear filters
            </Button>
          </div>
        ) : (
          <AnimatePresence>
            {visibleCards.map((card, i) => {
              const status = getCardStatus(card);
              return (
                <motion.div
                  key={card.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, x: -50 }}
                  transition={{ delay: i * 0.03 }}
                  className="bg-card rounded-xl border border-border/50 p-4 hover:shadow-md transition-shadow group"
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <Badge variant="secondary" className={cn('text-[10px]', statusColors[status])}>
                          {status}
                        </Badge>
                        {card.front_image_url && <span className="text-xs text-muted-foreground">🖼️</span>}
                        {card.audio_url && <span className="text-xs text-muted-foreground">🔊</span>}
                      </div>
                      <p className="font-medium [overflow-wrap:anywhere]">{card.front_text}</p>
                      <CardBackPanel card={card} />
                    </div>

                    <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity ml-3 shrink-0">
                      <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => openEdit(card)}>
                        <Pencil className="w-3.5 h-3.5" />
                      </Button>
                      <Button
                        size="icon" variant="ghost" className="h-8 w-8 text-destructive"
                        onClick={() => setConfirm({
                          title: 'Delete this card?',
                          description: 'This card will be permanently deleted. You can undo right after.',
                          onConfirm: () => deleteCard.mutate(card),
                        })}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        )}
      </div>

      {/* ── Card form dialog ───────────────────────────────────────────────── */}
      <Dialog open={showForm} onOpenChange={(open) => { if (!open) closeModal(); }}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editingCard ? 'Edit Card' : 'Add New Card'}</DialogTitle>
          </DialogHeader>
          <CardForm
            key={editingCard?.id ?? 'new'}
            initialData={editingCard}
            existingCards={cards}
            onSubmit={handleFormSubmit}
            onCancel={closeModal}
            isLoading={createCard.isPending || updateCard.isPending}
          />
        </DialogContent>
      </Dialog>

      {/* ── Bulk add dialog ────────────────────────────────────────────────── */}
      <Dialog open={showBulkAdd} onOpenChange={setShowBulkAdd}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Bulk add cards</DialogTitle>
          </DialogHeader>
          <BulkCardForm
            onSubmit={(rows) => bulkCreateCards.mutate(rows)}
            onCancel={() => setShowBulkAdd(false)}
            isLoading={bulkCreateCards.isPending}
            existingFronts={existingFronts}
          />
        </DialogContent>
      </Dialog>

      {/* ── Edit deck dialog ───────────────────────────────────────────────── */}
      <Dialog open={showEditDeck} onOpenChange={setShowEditDeck}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit Deck</DialogTitle>
          </DialogHeader>
          <CreateDeckForm
            initialData={deck}
            onSubmit={(data) => updateDeck.mutate(data)}
            isLoading={updateDeck.isPending}
          />
        </DialogContent>
      </Dialog>

      {/* ── Study setup modal ──────────────────────────────────────────────── */}
      <StudySetupModal
        open={showStudyModal}
        onOpenChange={setShowStudyModal}
        deck={deck}
        allDecks={deck ? [deck] : []}
        allCards={cards}
        dueCount={dueCount}
      />

      {/* ── Delete confirmation ────────────────────────────────────────────── */}
      <AlertDialog open={Boolean(confirm)} onOpenChange={(open) => { if (!open) setConfirm(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm?.title}</AlertDialogTitle>
            <AlertDialogDescription>{confirm?.description}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => { confirm?.onConfirm(); setConfirm(null); }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
