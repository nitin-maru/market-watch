import type { Candle } from "@/domain/types";

const MIN_PRICE = 5; // paise
const DAILY_MOVE = 0.02; // close-to-close move of at most ±2%
const GAP = 0.005; // open within ±0.5% of the previous close
const WICK = 0.01; // high/low reach up to 1% beyond the body

/** Deterministic pseudo-random numbers in [0, 1) for a string seed (FNV-1a hash + mulberry32). */
export function seededRandom(seed: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  let s = h >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The `count` weekdays before `end` (UTC calendar), oldest first. */
function weekdaysBefore(end: Date, count: number): string[] {
  const out: string[] = [];
  const d = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate()));
  while (out.length < count) {
    d.setUTCDate(d.getUTCDate() - 1);
    const day = d.getUTCDay();
    if (day !== 0 && day !== 6) out.push(d.toISOString().slice(0, 10));
  }
  return out.reverse();
}

/**
 * Synthetic daily candles for the demo feed, ending with a close of `lastClose`
 * on the weekday before `end`. The same id always gives the same history.
 */
export function demoDailyCandles(id: string, lastClose: number, days: number, end: Date): Candle[] {
  const rand = seededRandom(id);
  const signed = () => rand() * 2 - 1;
  const baseVolume = 100_000 + Math.floor(rand() * 4_900_000);
  const dates = weekdaysBefore(end, days);

  // Walk closes backwards from the known last close.
  const closes = new Array<number>(days);
  closes[days - 1] = lastClose;
  for (let i = days - 2; i >= 0; i--) {
    closes[i] = Math.max(MIN_PRICE, Math.round(closes[i + 1] / (1 + signed() * DAILY_MOVE)));
  }

  return dates.map((date, i) => {
    const close = closes[i];
    const prev = i === 0 ? close : closes[i - 1];
    const open = Math.max(MIN_PRICE, Math.round(prev * (1 + signed() * GAP)));
    const high = Math.round(Math.max(open, close) * (1 + rand() * WICK));
    const low = Math.max(MIN_PRICE, Math.round(Math.min(open, close) * (1 - rand() * WICK)));
    const volume = Math.max(1, Math.round(baseVolume * (0.5 + rand())));
    return { date, open, high, low, close, volume };
  });
}
