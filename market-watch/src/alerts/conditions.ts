import { formatINR } from "@/domain/money";
import type { Candle, Direction, Quote } from "@/domain/types";
import { rsi, sma } from "@/research/indicators";

export type MaPeriod = 20 | 50 | 200;

/** What an alert watches. Every condition reduces to a value crossing a level (see `measure`). */
export type Condition =
  | { type: "price"; direction: Direction; threshold: number } // paise
  | { type: "percentChange"; direction: Direction; pct: number } // vs previous close; negative for "below"
  | { type: "prevDayBreak"; direction: Direction } // above yesterday's high / below its low
  | { type: "week52Break"; direction: Direction } // above the 52-week high / below the low (completed candles)
  | { type: "maCross"; direction: Direction; period: MaPeriod } // price vs SMA of completed closes
  | { type: "rsiLevel"; direction: Direction; level: number } // RSI(14) of closes plus the live price
  | { type: "volumeSpike"; multiple: number }; // today's volume vs 20-day average

export type ConditionType = Condition["type"];

/** Levels for one instrument on one IST date, from completed daily candles only. */
export type DayContext = {
  date: string;
  prevHigh?: number;
  prevLow?: number;
  high52?: number;
  low52?: number;
  closes: number[];
  sma: Partial<Record<MaPeriod, number>>;
  avgVolume20?: number;
};

export const EMPTY_CONTEXT: DayContext = { date: "", closes: [], sma: {} };

const PERIODS: MaPeriod[] = [20, 50, 200];
const YEAR = 250;
const RSI_MIN_CLOSES = 15;

export function buildDayContext(history: Candle[], date: string): DayContext {
  const done = history.filter((c) => c.date < date);
  const closes = done.map((c) => c.close);
  const ctx: DayContext = { date, closes, sma: {} };
  const last = done.at(-1);
  if (last) {
    ctx.prevHigh = last.high;
    ctx.prevLow = last.low;
    const year = done.slice(-YEAR);
    ctx.high52 = Math.max(...year.map((c) => c.high));
    ctx.low52 = Math.min(...year.map((c) => c.low));
  }
  for (const p of PERIODS) {
    if (closes.length >= p) {
      const v = sma(closes, p).at(-1);
      if (v != null) ctx.sma[p] = v;
    }
  }
  if (done.length >= 20) {
    const avg = done.slice(-20).reduce((s, c) => s + c.volume, 0) / 20;
    if (avg > 0) ctx.avgVolume20 = avg;
  }
  return ctx;
}

export function directionOf(c: Condition): Direction {
  return c.type === "volumeSpike" ? "above" : c.direction;
}

const pair = (value: number, level: number | undefined) => (level === undefined ? null : { value, level });

/** The value this condition watches and the level it must cross; null when the data isn't there. */
export function measure(c: Condition, q: Quote, ctx: DayContext): { value: number; level: number } | null {
  switch (c.type) {
    case "price":
      return { value: q.price, level: c.threshold };
    case "percentChange":
      return q.prevClose > 0 ? { value: ((q.price - q.prevClose) / q.prevClose) * 100, level: c.pct } : null;
    case "prevDayBreak":
      return pair(q.price, c.direction === "above" ? ctx.prevHigh : ctx.prevLow);
    case "week52Break":
      return pair(q.price, c.direction === "above" ? ctx.high52 : ctx.low52);
    case "maCross":
      return pair(q.price, ctx.sma[c.period]);
    case "rsiLevel": {
      if (ctx.closes.length < RSI_MIN_CLOSES) return null;
      const v = rsi([...ctx.closes, q.price]).at(-1);
      return v == null ? null : { value: v, level: c.level };
    }
    case "volumeSpike":
      return q.volume === undefined || ctx.avgVolume20 === undefined ? null : { value: q.volume / ctx.avgVolume20, level: c.multiple };
  }
}

/** Up to 2 decimals, trailing zeros dropped: 2 → "2", 2.5 → "2.5". */
export const num = (n: number) => String(Math.round(n * 100) / 100);

export function describeCondition(c: Condition): string {
  switch (c.type) {
    case "price":
      return `goes at or ${c.direction} ${formatINR(c.threshold)}`;
    case "percentChange":
      return `${c.direction === "above" ? "rises" : "falls"} ${num(Math.abs(c.pct))}% or more from previous close`;
    case "prevDayBreak":
      return c.direction === "above" ? "breaks above yesterday's high" : "breaks below yesterday's low";
    case "week52Break":
      return c.direction === "above" ? "breaks above its 52-week high" : "breaks below its 52-week low";
    case "maCross":
      return `crosses ${c.direction} its ${c.period}-day average`;
    case "rsiLevel":
      return c.direction === "above" ? `RSI(14) rises to ${num(c.level)} or above` : `RSI(14) falls to ${num(c.level)} or below`;
    case "volumeSpike":
      return `volume reaches ${num(c.multiple)}× its 20-day average`;
  }
}

export function conditionsEqual(a: Condition, b: Condition): boolean {
  const ka = Object.keys(a) as (keyof Condition)[];
  return a.type === b.type && ka.length === Object.keys(b).length && ka.every((k) => a[k] === (b as Record<string, unknown>)[k]);
}
