import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Volume2, RotateCcw, Lightbulb } from 'lucide-react';
import MarkdownContent from '@/components/MarkdownContent';

export default function FlashcardViewer({ card, isFlipped: controlledFlip, onToggle }) {
  const [localFlip, setLocalFlip] = useState(false);
  const [showHint, setShowHint] = useState(false);
  // Controlled when a parent passes isFlipped/onToggle; otherwise self-managed.
  const isFlipped = controlledFlip ?? localFlip;
  const toggle = onToggle ?? (() => setLocalFlip((f) => !f));
  const audioRef = useRef(null);

  // Reset the hint reveal whenever the card changes.
  useEffect(() => setShowHint(false), [card.id]);

  const playAudio = (e) => {
    e.stopPropagation();
    if (audioRef.current) {
      audioRef.current.currentTime = 0;
      audioRef.current.play();
    }
  };

  return (
    <div className="w-full max-w-lg mx-auto">
      <div
        className="perspective-1000 cursor-pointer"
        onClick={toggle}
      >
        <motion.div
          className="relative w-full aspect-[3/2] preserve-3d"
          animate={{ rotateY: isFlipped ? 180 : 0 }}
          transition={{ duration: 0.6, type: 'spring', stiffness: 200, damping: 25 }}
        >
          {/* ── Front face ── */}
          <div className="absolute inset-0 backface-hidden rounded-2xl bg-card border border-border shadow-xl overflow-hidden">
            <div className="absolute top-3 left-3 z-10">
              <span className="text-[10px] uppercase tracking-widest font-semibold text-muted-foreground/60 bg-muted px-2 py-0.5 rounded-full">
                Front
              </span>
            </div>
            <div className="flex flex-col items-center justify-center h-full p-8 text-center">
              {card.front_image_url && (
                <img
                  src={card.front_image_url}
                  alt=""
                  className="max-h-24 rounded-lg mb-4 object-contain"
                />
              )}
              <p className="text-xl md:text-2xl font-heading font-semibold leading-relaxed [overflow-wrap:anywhere] max-w-full">
                {card.front_text}
              </p>
              {card.audio_url && (
                <button
                  onClick={playAudio}
                  className="mt-4 p-2.5 rounded-full bg-primary/10 text-primary hover:bg-primary/20 transition-colors"
                >
                  <Volume2 className="w-5 h-5" />
                </button>
              )}

              {card.hint && (
                showHint ? (
                  <p className="mt-4 text-sm text-muted-foreground italic [overflow-wrap:anywhere] max-w-full">
                    💡 {card.hint}
                  </p>
                ) : (
                  <button
                    onClick={(e) => { e.stopPropagation(); setShowHint(true); }}
                    className="mt-4 flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
                  >
                    <Lightbulb className="w-3.5 h-3.5" /> Show hint
                  </button>
                )
              )}
            </div>
            <div className="absolute bottom-4 inset-x-0 text-center">
              <span className="text-xs text-muted-foreground flex items-center justify-center gap-1">
                <RotateCcw className="w-3 h-3" /> Tap to reveal
              </span>
            </div>
          </div>

          {/* ── Back face ── */}
          <div className="absolute inset-0 backface-hidden rotate-y-180 rounded-2xl bg-card border border-border shadow-xl overflow-hidden">
            <div className="absolute top-3 left-3 z-10">
              <span className="text-[10px] uppercase tracking-widest font-semibold text-primary bg-primary/10 px-2 py-0.5 rounded-full">
                Answer
              </span>
            </div>

            {/* Scrollable content area so long Markdown doesn't overflow */}
            <div className="h-full pt-10 pb-4 px-6 overflow-y-auto flex flex-col items-center justify-start">
              {card.back_image_url && (
                <img
                  src={card.back_image_url}
                  alt=""
                  className="max-h-24 rounded-lg mb-3 object-contain self-center"
                />
              )}
              {/* Render Markdown on the back side */}
              <div className="w-full text-primary" onClick={(e) => e.stopPropagation()}>
                <MarkdownContent content={card.back_text} className="text-sm md:text-base" />
              </div>
            </div>
          </div>
        </motion.div>
      </div>

      {card.audio_url && <audio ref={audioRef} src={card.audio_url} preload="auto" />}
    </div>
  );
}
