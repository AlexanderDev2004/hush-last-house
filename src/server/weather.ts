/**
 * Seconds until the next thunder/lightning strike.
 *
 * The rain bed is the shared measure of how violent the storm is. Heavy rain
 * should feel dangerous, not just darker: strikes arrive about twice as often
 * as they do in a steady drizzle.
 */
export function thunderInterval(rain: number, rng: () => number = Math.random): number {
  const r = Math.max(0, Math.min(1, rain));
  if (r >= 0.72) return 12 + rng() * 14;
  if (r >= 0.5) return 24 + rng() * 18;
  return 45 + rng() * 25;
}
