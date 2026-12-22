"use client";

import { useAppStore } from "@/state/app-store";
import { splitSections } from "@/watchlist/ordering";
import { QuoteRow } from "./QuoteRow";

export function Watchlist({ selected, onSelect }: { selected?: string; onSelect: (id: string) => void }) {
  const { watchlist, ready } = useAppStore();
  if (!ready) return <p className="text-sm text-muted">Loading…</p>;
  if (watchlist.length === 0) return <p className="rounded-lg border border-dashed border-line p-4 text-sm text-muted">Search above to add instruments.</p>;
  const { pinned, others } = splitSections(watchlist);
  const section = (items: typeof pinned) => (
    <ul className="space-y-2">
      {items.map((item, i) => (
        <QuoteRow key={item.instrumentId} item={item} isFirst={i === 0} isLast={i === items.length - 1} selected={selected === item.instrumentId} onSelect={() => onSelect(item.instrumentId)} />
      ))}
    </ul>
  );
  return (
    <div className="space-y-3">
      {pinned.length > 0 && (
        <section aria-labelledby="pinned-h">
          <h2 id="pinned-h" className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Pinned</h2>
          {section(pinned)}
        </section>
      )}
      {pinned.length > 0 && others.length > 0 && <hr className="border-line" />}
      {others.length > 0 && (
        <section aria-labelledby="others-h">
          <h2 id="others-h" className={pinned.length ? "mb-2 text-xs font-semibold uppercase tracking-wide text-muted" : "sr-only"}>Watchlist</h2>
          {section(others)}
        </section>
      )}
    </div>
  );
}
