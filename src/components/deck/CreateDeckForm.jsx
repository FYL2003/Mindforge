import React, { useState } from 'react';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';

const colors = ['indigo', 'rose', 'emerald', 'amber', 'sky', 'violet', 'pink', 'teal'];
const colorClasses = {
  indigo: 'bg-indigo-500',
  rose: 'bg-rose-500',
  emerald: 'bg-emerald-500',
  amber: 'bg-amber-500',
  sky: 'bg-sky-500',
  violet: 'bg-violet-500',
  pink: 'bg-pink-500',
  teal: 'bg-teal-500',
};
const icons = ['📚', '🧠', '🔬', '🌍', '💻', '🎵', '🏥', '📐', '🎨', '🗣️', '📖', '⚡'];

export default function CreateDeckForm({ onSubmit, initialData, isLoading }) {
  const [form, setForm] = useState({
    title: initialData?.title || '',
    description: initialData?.description || '',
    color: initialData?.color || 'indigo',
    icon: initialData?.icon || '📚',
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    onSubmit(form);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="space-y-2">
        <Label htmlFor="title">Deck Name</Label>
        <Input
          id="title"
          placeholder="e.g., Spanish Vocabulary"
          value={form.title}
          onChange={(e) => setForm({ ...form, title: e.target.value })}
          className="h-12 text-base"
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="desc">Description</Label>
        <Textarea
          id="desc"
          placeholder="What will you study?"
          value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
          className="resize-none"
          rows={3}
        />
      </div>

      <div className="space-y-2">
        <Label>Icon</Label>
        <div className="flex flex-wrap gap-2">
          {icons.map(icon => (
            <button
              key={icon}
              type="button"
              onClick={() => setForm({ ...form, icon })}
              className={`w-10 h-10 rounded-lg flex items-center justify-center text-lg transition-all ${
                form.icon === icon ? 'bg-primary/10 ring-2 ring-primary scale-110' : 'bg-muted hover:bg-muted/80'
              }`}
            >
              {icon}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <Label>Color</Label>
        <div className="flex flex-wrap gap-2">
          {colors.map(color => (
            <button
              key={color}
              type="button"
              onClick={() => setForm({ ...form, color })}
              className={`w-8 h-8 rounded-full ${colorClasses[color]} transition-all ${
                form.color === color ? 'ring-2 ring-offset-2 ring-primary scale-110' : 'opacity-70 hover:opacity-100'
              }`}
            />
          ))}
        </div>
      </div>

      <Button type="submit" className="w-full h-12 text-base font-medium" disabled={isLoading || !form.title.trim()}>
        {isLoading ? 'Creating...' : initialData ? 'Update Deck' : 'Create Deck'}
      </Button>
    </form>
  );
}
