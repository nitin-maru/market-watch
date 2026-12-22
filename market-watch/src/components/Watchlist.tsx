"use client";

import { useState } from "react";
import { useAppStore } from "@/state/app-store";
import { splitSections } from "@/watchlist/ordering";
import { allTags, filterByTag } from "@/watchlist/tags";
import { QuoteRow } from "./QuoteRow";

const chip = "shrink-0 rounded-full border px-2.5 py-0.5 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

/** The active list. Give it `key={activeListId}` so the tag filter resets when the list changes. */
export function Watchlist({ selected, onSelect }: { selected?: string; onSelect: (id: string) => void }) {
  const { watchlist, ready } = useAppStore();
  const [picked, setPicked] = useState<string>();
  if (!ready) return <p className="text-sm text-muted">Loading…</p>;
  if (watchlist.length === 0) return <p className="rounded-lg border border-dashed border-line p-4 text-sm text-muted">Search above to add instruments to this list.</p>;

  const tags = allTags(watchlist);
  const tag = picked && tags.some((t) => t.toLowerCase() === picked.toLowerCase()) ? picked : undefined;
  const { pinned, others } = splitSections(watchlist);
  const shownPinned = filterByTag(pinned, tag);
  const shownOthers = filterByTag(others, tag);

  const section = (items: typeof pinned) => (
    <ul className="space-y-2">
      {items.map((item, i) => (
        <QuoteRow
          key={item.instrumentId}
          item={item}
          // Reordering a filtered view would jump past hidden rows, so it waits until the filter is cleared.
          canMove={!tag}
          isFirst={i === 0}
          isLast={i === items.length - 1}
          selected={selected === item.instrumentId}
          onSelect={() => onSelect(item.instrumentId)}
        />
      ))}
    </ul>
  );
  return (
    <div className="space-y-3">
      {tags.length > 0 && (
        <div role="group" aria-label="Filter by tag" className="flex flex-wrap gap-1">
          <button className={`${chip} ${!tag ? "border-accent bg-accent text-white" : "border-line hover:border-accent"}`} aria-pressed={!tag} onClick={() => setPicked(undefined)}>All</button>
          {tags.map((t) => {
            const on = tag?.toLowerCase() === t.toLowerCase();
            return (
              <button key={t} className={`${chip} ${on ? "border-accent bg-accent text-white" : "border-line hover:border-accent"}`} aria-pressed={on} onClick={() => setPicked(on ? undefined : t)}>
                #{t}
              </button>
            );
          })}
        </div>
      )}
      {shownPinned.length > 0 && (
        <section aria-labelledby="pinned-h">
          <h2 id="pinned-h" className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Pinned</h2>
          {section(shownPinned)}
        </section>
      )}
      {shownPinned.length > 0 && shownOthers.length > 0 && <hr className="border-line" />}
      {shownOthers.length > 0 && (
        <section aria-labelledby="others-h">
          <h2 id="others-h" className={shownPinned.length ? "mb-2 text-xs font-semibold uppercase tracking-wide text-muted" : "sr-only"}>Watchlist</h2>
          {section(shownOthers)}
        </section>
      )}
    </div>
  );
}
