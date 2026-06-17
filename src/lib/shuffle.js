/**
 * Fisher-Yates shuffle — returns a new array, never mutates the input.
 * Guaranteed unbiased, O(n).
 */
export function shuffleArray(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Pick `n` random unique items from `arr`.
 * If n >= arr.length the full shuffled array is returned.
 */
export function pickRandom(arr, n) {
  return shuffleArray(arr).slice(0, Math.min(n, arr.length));
}
