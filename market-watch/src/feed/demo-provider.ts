import { DEMO_BASE_PRICES } from "@/data/catalog";
import type { Candle, IntradayPoint, Quote } from "@/domain/types";
import { demoDailyCandles } from "./demo-history";
import type { QuoteProvider } from "./provider";

const SOURCE = "Simulated demo feed";
const MAX_STEP = 0.003; // ±0.3% per tick
const MIN_PRICE = 5; // paise
const HISTORY_DAYS = 250; // about one trading year
const INTRADAY_CAP = 400;
const TICKS_PER_SESSION = 15_000; // 6¼ hours at 1.5 s, used to pace demo volume

type Options = {
  tickMs?: number;
  random?: () => number;
  now?: () => Date;
  setInterval?: typeof setInterval;
  clearInterval?: typeof clearInterval;
};

type Sub = { ids: string[]; onQuote: (q: Quote) => void };

type Day = {
  price: number;
  high: number;
  low: number;
  volume: number;
  points: IntradayPoint[];
  candles: Candle[];
  high52w: number;
  low52w: number;
  volumePerTick: number;
};

export function createDemoProvider(opts: Options = {}): QuoteProvider {
  const tickMs = opts.tickMs ?? 1500;
  const random = opts.random ?? Math.random;
  const now = opts.now ?? (() => new Date());
  const setI = opts.setInterval ?? setInterval;
  const clearI = opts.clearInterval ?? clearInterval;

  const days = new Map<string, Day>();
  const subs = new Set<Sub>();
  let timer: ReturnType<typeof setInterval> | undefined;
  let paused = false;

  const base = (id: string): number | undefined => DEMO_BASE_PRICES[id];

  /** Session state for a known id, created on first use (the history is seeded, so it is stable). */
  const day = (id: string): Day => {
    let d = days.get(id);
    if (!d) {
      const open = base(id)!;
      const candles = demoDailyCandles(id, open, HISTORY_DAYS, now());
      const avgVolume = candles.reduce((s, c) => s + c.volume, 0) / candles.length;
      d = {
        price: open,
        high: open,
        low: open,
        volume: 0,
        points: [],
        candles,
        high52w: Math.max(...candles.map((c) => c.high)),
        low52w: Math.min(...candles.map((c) => c.low)),
        volumePerTick: avgVolume / TICKS_PER_SESSION,
      };
      days.set(id, d);
    }
    return d;
  };

  const record = (d: Day, at: string) => {
    d.points.push({ at, price: d.price });
    if (d.points.length > INTRADAY_CAP) d.points.shift();
  };

  const quote = (id: string): Quote => {
    const d = day(id);
    const ts = now().toISOString();
    const prevClose = base(id)!;
    return {
      instrumentId: id,
      price: d.price,
      prevClose,
      currency: "INR",
      source: SOURCE,
      feedMode: "demo",
      exchangeTimestamp: ts,
      receivedAt: ts,
      open: prevClose,
      dayHigh: d.high,
      dayLow: d.low,
      volume: d.volume,
      high52w: Math.max(d.high52w, d.high),
      low52w: Math.min(d.low52w, d.low),
    };
  };

  const step = (id: string) => {
    const d = day(id);
    d.price = Math.max(MIN_PRICE, Math.round(d.price * (1 + (random() * 2 - 1) * MAX_STEP)));
    d.high = Math.max(d.high, d.price);
    d.low = Math.min(d.low, d.price);
    d.volume += Math.max(1, Math.round(d.volumePerTick * (0.5 + random())));
    record(d, now().toISOString());
  };

  const tick = () => {
    const ids = new Set([...subs].flatMap((s) => s.ids));
    ids.forEach(step);
    for (const s of subs) s.ids.forEach((id) => s.onQuote(quote(id)));
  };

  const sync = () => {
    const want = subs.size > 0 && !paused;
    if (want && timer === undefined) timer = setI(tick, tickMs);
    if (!want && timer !== undefined) {
      clearI(timer);
      timer = undefined;
    }
  };

  return {
    source: SOURCE,
    subscribe(instrumentIds, onQuote) {
      const sub: Sub = { ids: instrumentIds.filter((id) => base(id) !== undefined), onQuote };
      subs.add(sub);
      for (const id of sub.ids) {
        const d = day(id);
        if (d.points.length === 0) record(d, now().toISOString());
        onQuote(quote(id));
      }
      sync();
      return () => {
        subs.delete(sub);
        sync();
      };
    },
    marketStatus: () => ({ state: "open", label: "Demo market (always open)" }),
    pause() {
      paused = true;
      sync();
    },
    resume() {
      paused = false;
      sync();
    },
    dailyHistory: (id) => (base(id) === undefined ? [] : [...day(id).candles]),
    intraday: (id) => [...(days.get(id)?.points ?? [])],
  };
}
