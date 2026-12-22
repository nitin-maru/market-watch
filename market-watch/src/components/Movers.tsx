"use client";

import { formatINR } from "@/domain/money";
import { movers, type Mover } from "@/research/movers";
import { researchUniverse } from "@/research/universe";
import { useAllQuotes, useAppStore } from "@/state/app-store";
import { Change } from "./Change";

const UNIVERSE = researchUniverse();

/** A row in a research list: select it if it's in the active list, otherwise offer to add it. */
export function MoverRow({ m, onSelect, extra }: { m: Mover; onSelect: (id: string) => void; extra?: React.ReactNode }) {
  const { watchlist, add } = useAppStore();
  const id = m.instrument.id;
  const listed = watchlist.some((w) => w.instrumentId === id);
  const cell = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded";
  return (
    <li className="flex items-center justify-between gap-2 py-1 text-sm">
      {listed ? (
        <button className={`min-w-0 truncate text-left font-semibold hover:underline ${cell}`} onClick={() => onSelect(id)}>{m.instrument.symbol}</button>
      ) : (
        <span className="flex min-w-0 items-center gap-1">
          <span className="truncate font-semibold">{m.instrument.symbol}</span>
          <button className={`shrink-0 px-1 text-xs text-accent hover:underline ${cell}`} aria-label={`Add ${m.instrument.symbol} to this list`} onClick={() => { add(id); onSelect(id); }}>
            + Add
          </button>
        </span>
      )}
      {extra}
      <span className="flex shrink-0 items-baseline gap-2 text-xs">
        <span className="font-mono tabular-nums">{formatINR(m.quote.price)}</span>
        <Change pct={m.changePct} />
      </span>
    </li>
  );
}

export function Movers({ onSelect }: { onSelect: (id: string) => void }) {
  const quotes = useAllQuotes();
  const { gainers, losers, active } = movers(UNIVERSE, quotes);
  const block = (title: string, items: Mover[], extra?: (m: Mover) => React.ReactNode) => (
    <section aria-label={title} className="min-w-0 rounded-lg border border-line bg-surface px-3 py-2">
      <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">{title}</h3>
      {items.length === 0 ? (
        <p className="py-1 text-sm text-muted">Nothing yet.</p>
      ) : (
        <ol className="divide-y divide-line">{items.map((m) => <MoverRow key={m.instrument.id} m={m} onSelect={onSelect} extra={extra?.(m)} />)}</ol>
      )}
    </section>
  );
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {block("Top gainers", gainers)}
      {block("Top losers", losers)}
      {block("Most active", active, (m) => (
        <span className="ml-auto shrink-0 font-mono text-[11px] text-muted tabular-nums">{m.quote.volume!.toLocaleString("en-IN")} sh</span>
      ))}
    </div>
  );
}
