import type { Instrument, Quote } from "@/domain/types";

export const inst = (symbol: string): Instrument => ({ id: `NSE:${symbol}`, exchange: "NSE", symbol, name: symbol, instrumentType: "equity" });

export const quote = (symbol: string, price: number, extra: Partial<Quote> = {}): Quote => ({
  instrumentId: `NSE:${symbol}`,
  price,
  prevClose: 10000,
  currency: "INR",
  source: "test",
  feedMode: "demo",
  exchangeTimestamp: "2026-12-22T05:00:00.000Z",
  receivedAt: "2026-12-22T05:00:00.000Z",
  ...extra,
});

export const byId = (qs: Quote[]) => Object.fromEntries(qs.map((q) => [q.instrumentId, q]));
