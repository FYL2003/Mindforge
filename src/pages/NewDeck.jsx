import React from 'react';
import { db } from '@/lib/db';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import CreateDeckForm from '@/components/deck/CreateDeckForm';

export default function NewDeck() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const createMutation = useMutation({
    mutationFn: (data) => db.Deck.create(data),
    onSuccess: (deck) => {
      queryClient.invalidateQueries({ queryKey: ['decks'] });
      toast.success('Deck created');
      navigate(`/decks/${deck.id}`);
    },
    onError: (e) => toast.error(`Couldn't create deck: ${e.message}`),
  });

  return (
    <div className="max-w-lg mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <Link to="/decks" className="p-2 hover:bg-muted rounded-lg transition-colors">
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <h1 className="text-2xl font-display font-bold">Create New Deck</h1>
      </div>

      <div className="bg-card rounded-2xl border border-border/50 p-6">
        <CreateDeckForm onSubmit={createMutation.mutate} isLoading={createMutation.isPending} />
      </div>
    </div>
  );
}
