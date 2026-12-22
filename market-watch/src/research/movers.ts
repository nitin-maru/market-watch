import type { Instrument, Quote } from "@/domain/types";

/** Percent move from the previous close (unrounded); 0 when there is no previous close. */
export function changePct(q: Pick<Quote, "price" | "prevClose">): number {
  return q.prevClose ? ((q.price - q.prevClose) / q.prevClose) * 100 : 0;
}

export type Mover = { instrument: Instrument; quote: Quote; changePct: number };

const byIdAsc = (a: Mover, b: Mover) => (a.instrument.id < b.instrument.id ? -1 : a.instrument.id > b.instrument.id ? 1 : 0);

/** Quoted instruments of `universe` as movers, in universe order. */
export function quoted(universe: Instrument[], quotes: Readonly<Record<string, Quote>>): Mover[] {
  return universe.flatMap((instrument) => {
    const quote = quotes[instrument.id];
    return quote ? [{ instrument, quote, changePct: changePct(quote) }] : [];
  });
}

/** Top gainers, top losers and most active (by volume) among the quoted instruments. */
export function movers(universe: Instrument[], quotes: Readonly<Record<string, Quote>>, limit = 5) {
  const all = quoted(universe, quotes);
  const gainers = all.filter((m) => m.changePct > 0).sort((a, b) => b.changePct - a.changePct || byIdAsc(a, b));
  const losers = all.filter((m) => m.changePct < 0).sort((a, b) => a.changePct - b.changePct || byIdAsc(a, b));
  const active = all.filter((m) => m.quote.volume !== undefined).sort((a, b) => b.quote.volume! - a.quote.volume! || byIdAsc(a, b));
  return { gainers: gainers.slice(0, limit), losers: losers.slice(0, limit), active: active.slice(0, limit) };
}
