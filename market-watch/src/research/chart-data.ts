import { istDate } from "@/domain/time";
import type { Candle, IntradayPoint, Quote } from "@/domain/types";
import { sma } from "./indicators";

export type ChartRange = "1D" | "1W" | "1M" | "1Y";
export type DailyRange = Exclude<ChartRange, "1D">;

/** Trading sessions shown per range. */
export const RANGE_DAYS: Record<DailyRange, number> = { "1W": 5, "1M": 21, "1Y": 250 };

/** Today's (still forming) candle from the live quote, dated in IST; null if the quote lacks the day's figures. */
export function todayCandle(q: Quote): Candle | null {
  if (q.open === undefined || q.dayHigh === undefined || q.dayLow === undefined || q.volume === undefined) return null;
  return { date: istDate(q.exchangeTimestamp), open: q.open, high: q.dayHigh, low: q.dayLow, close: q.price, volume: q.volume };
}

function withToday(history: Candle[], today: Candle | null): Candle[] {
  if (!today) return history;
  return [...history.filter((c) => c.date !== today.date), today];
}

/** The last sessions for a range, ending with today's candle when there is one. */
export function candleSeries(history: Candle[], today: Candle | null, range: DailyRange): Candle[] {
  return withToday(history, today).slice(-RANGE_DAYS[range]);
}

/** Moving average of closes, computed over the whole history and then cut to the range. */
export function averageSeries(history: Candle[], today: Candle | null, range: DailyRange, period: 20 | 50): { date: string; value: number }[] {
  const all = withToday(history, today);
  const avg = sma(all.map((c) => c.close), period);
  return all
    .map((c, i) => ({ date: c.date, value: avg[i] }))
    .slice(-RANGE_DAYS[range])
    .filter((p): p is { date: string; value: number } => p.value !== null);
}

/** Session prices as UTC-second points, strictly increasing (the last price in a second wins). */
export function intradaySeries(points: IntradayPoint[]): { time: number; value: number }[] {
  const out: { time: number; value: number }[] = [];
  for (const p of points) {
    const time = Math.floor(Date.parse(p.at) / 1000);
    const last = out.at(-1);
    if (last && time <= last.time) last.value = p.price;
    else out.push({ time, value: p.price });
  }
  return out;
}

/** Candle colours: up candles are hollow (outline only) and down candles filled, so direction never relies on colour alone. */
export function candleColors(up: string, down: string) {
  return { upColor: "transparent", borderUpColor: up, wickUpColor: up, downColor: down, borderDownColor: down, wickDownColor: down };
}

/** lightweight-charts throws if `update` gets a time older than the last bar; equal times replace it. */
export function isNewer(time: number | string, last: number | string | undefined): boolean {
  return last === undefined || time >= last;
}
