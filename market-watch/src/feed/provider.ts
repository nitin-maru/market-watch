import type { Candle, IntradayPoint, Quote } from "@/domain/types";

export type MarketStatus = { state: "open" | "closed"; label: string };

/** Seam for market data. Swap the demo feed for an authorised provider here. */
export interface QuoteProvider {
  readonly source: string;
  /** Emits normalised quotes for the given ids; returns an unsubscribe function. */
  subscribe(instrumentIds: string[], onQuote: (q: Quote) => void): () => void;
  marketStatus(now: Date): MarketStatus;
  pause(): void;
  resume(): void;
  /** Completed daily candles, oldest first ([] when unknown). Optional: not every source has history. */
  dailyHistory?(instrumentId: string): Candle[];
  /** Prices observed this session, oldest first ([] when none yet). */
  intraday?(instrumentId: string): IntradayPoint[];
}
