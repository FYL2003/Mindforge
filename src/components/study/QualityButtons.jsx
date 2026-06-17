import React from 'react';
import { motion } from 'framer-motion';
import { X, Frown, Meh, Smile, ThumbsUp, Zap } from 'lucide-react';

const ratings = [
  { quality: 0, label: 'Again', icon: X, color: 'bg-red-500 hover:bg-red-600', desc: 'Forgot completely' },
  { quality: 1, label: 'Hard', icon: Frown, color: 'bg-orange-500 hover:bg-orange-600', desc: 'Barely remembered' },
  { quality: 3, label: 'Good', icon: Smile, color: 'bg-emerald-500 hover:bg-emerald-600', desc: 'Recalled with effort' },
  { quality: 5, label: 'Easy', icon: Zap, color: 'bg-primary hover:bg-primary/90', desc: 'Instant recall' },
];

export default function QualityButtons({ onRate, disabled }) {
  return (
    <div className="grid grid-cols-4 gap-2 sm:gap-3 w-full max-w-lg mx-auto">
      {ratings.map((rating, i) => (
        <motion.button
          key={rating.quality}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: i * 0.08 }}
          onClick={() => onRate(rating.quality)}
          disabled={disabled}
          className={`flex flex-col items-center gap-1.5 p-3 sm:p-4 rounded-xl text-white ${rating.color} transition-all active:scale-95 disabled:opacity-50`}
        >
          <rating.icon className="w-5 h-5" />
          <span className="text-xs sm:text-sm font-semibold">{rating.label}</span>
          <span className="text-[10px] opacity-80 hidden sm:block">{rating.desc}</span>
        </motion.button>
      ))}
    </div>
  );
}
