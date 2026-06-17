import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Layers, Clock, CheckCircle, ArrowRight } from 'lucide-react';

const colorMap = {
  indigo: 'from-indigo-500 to-indigo-600',
  rose: 'from-rose-500 to-rose-600',
  emerald: 'from-emerald-500 to-emerald-600',
  amber: 'from-amber-500 to-amber-600',
  sky: 'from-sky-500 to-sky-600',
  violet: 'from-violet-500 to-violet-600',
  pink: 'from-pink-500 to-pink-600',
  teal: 'from-teal-500 to-teal-600',
};

export default function DeckCard({ deck, stats, index = 0 }) {
  const gradient = colorMap[deck.color] || colorMap.indigo;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.05, duration: 0.4 }}
    >
      <Link to={`/decks/${deck.id}`} className="block group">
        <div className="relative bg-card rounded-2xl border border-border/50 overflow-hidden hover:shadow-lg hover:shadow-primary/5 transition-all duration-300 hover:-translate-y-1">
          {/* Color strip */}
          <div className={`h-1.5 bg-gradient-to-r ${gradient}`} />
          
          <div className="p-5">
            <div className="flex items-start justify-between mb-4">
              <div className="flex items-center gap-3">
                <span className="text-2xl">{deck.icon || '📚'}</span>
                <div>
                  <h3 className="font-heading font-semibold text-foreground group-hover:text-primary transition-colors">
                    {deck.title}
                  </h3>
                  {deck.description && (
                    <p className="text-sm text-muted-foreground line-clamp-1 mt-0.5">{deck.description}</p>
                  )}
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-muted-foreground group-hover:text-primary group-hover:translate-x-1 transition-all" />
            </div>

            <div className="flex items-center gap-4 text-xs text-muted-foreground">
              <div className="flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5" />
                <span>{stats.total} cards</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-accent" />
                <span>{stats.due} due</span>
              </div>
              <div className="flex items-center gap-1.5">
                <CheckCircle className="w-3.5 h-3.5 text-emerald-500" />
                <span>{stats.learned} learned</span>
              </div>
            </div>
          </div>
        </div>
      </Link>
    </motion.div>
  );
}
