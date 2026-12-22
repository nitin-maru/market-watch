import { DEMO_BASE_PRICES } from "@/data/catalog";
import type { Quote } from "@/domain/types";
import type { QuoteProvider } from "./provider";

const SOURCE = "Simulated demo feed";
const MAX_STEP = 0.003; // ±0.3% per tick
const MIN_PRICE = 5; // paise

type Options = {
  tickMs?: number;
  random?: () => number;
  now?: () => Date;
  setInterval?: typeof setInterval;
  clearInterval?: typeof clearInterval;
};

type Sub = { ids: string[]; onQuote: (q: Quote) => void };

export function createDemoProvider(opts: Options = {}): QuoteProvider {
  const tickMs = opts.tickMs ?? 1500;
  const random = opts.random ?? Math.random;
  const now = opts.now ?? (() => new Date());
  const setI = opts.setInterval ?? setInterval;
  const clearI = opts.clearInterval ?? clearInterval;

  const prices = new Map<string, number>();
  const subs = new Set<Sub>();
  let timer: ReturnType<typeof setInterval> | undefined;
  let paused = false;

  const base = (id: string) => DEMO_BASE_PRICES[id];

  const quote = (id: string): Quote => {
    const ts = now().toISOString();
    return {
      instrumentId: id,
      price: prices.get(id) ?? base(id),
      prevClose: base(id),
      currency: "INR",
      source: SOURCE,
      feedMode: "demo",
      exchangeTimestamp: ts,
      receivedAt: ts,
    };
  };

  const step = (id: string) => {
    const p = prices.get(id) ?? base(id);
    const next = Math.round(p * (1 + (random() * 2 - 1) * MAX_STEP));
    prices.set(id, Math.max(MIN_PRICE, next));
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
      sub.ids.forEach((id) => onQuote(quote(id)));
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
  };
}
