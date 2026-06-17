// SM-2 Spaced Repetition Algorithm

/**
 * Sanitise a raw card value that may be null (from DB) or undefined.
 * Returns a guaranteed numeric default.
 */
function safeNum(value, fallback) {
  const n = Number(value);
  return (value === null || value === undefined || isNaN(n)) ? fallback : n;
}

export function calculateNextReview(card, quality) {
  // quality: 0-5 (0=complete fail, 5=perfect)
  // Guard against null DB values — null coalesces to the default, undefined does not.
  let ease_factor  = safeNum(card.ease_factor,  2.5);
  let interval     = safeNum(card.interval,      0);
  let repetitions  = safeNum(card.repetitions,   0);

  if (quality >= 3) {
    // Correct response
    if (repetitions === 0) {
      interval = 1;
    } else if (repetitions === 1) {
      interval = 6;
    } else {
      interval = Math.round(interval * ease_factor);
    }
    repetitions += 1;
  } else {
    // Incorrect response
    repetitions = 0;
    interval = 1;
  }

  // Update ease factor (SM-2 formula)
  ease_factor = ease_factor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02));
  if (ease_factor < 1.3) ease_factor = 1.3;

  const now         = new Date();
  const next_review = new Date(now.getTime() + interval * 24 * 60 * 60 * 1000).toISOString();

  return {
    ease_factor:     Math.round(ease_factor * 100) / 100,
    interval,
    repetitions,
    next_review,
    last_reviewed:   now.toISOString(),
    total_reviews:   safeNum(card.total_reviews,   0) + 1,
    correct_reviews: safeNum(card.correct_reviews, 0) + (quality >= 3 ? 1 : 0),
  };
}

export function getCardStatus(card) {
  if (!card.next_review || safeNum(card.repetitions, 0) === 0) return 'new';
  const now  = new Date();
  const next = new Date(card.next_review);
  if (next <= now) return 'due';
  return 'learned';
}

export function getDueCards(cards) {
  const now = new Date();
  return cards.filter(card => {
    if (!card.next_review || safeNum(card.repetitions, 0) === 0) return true;
    return new Date(card.next_review) <= now;
  });
}
