"use client";

import { useId, useState } from "react";
import { searchInstruments } from "@/data/catalog";
import { useAppStore } from "@/state/app-store";

export function SearchBox({ onAdded }: { onAdded?: (id: string) => void }) {
  const { add, watchlist, ready } = useAppStore();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);
  const listId = useId();
  const results = searchInstruments(query, 8);
  const watched = new Set(watchlist.map((w) => w.instrumentId));
  const show = open && results.length > 0;

  const choose = (id: string) => {
    add(id);
    onAdded?.(id);
    setQuery("");
    setOpen(false);
  };

  return (
    <div className="relative">
      <label htmlFor={`${listId}-input`} className="sr-only">
        Search instruments
      </label>
      <input
        id={`${listId}-input`}
        role="combobox"
        aria-expanded={show}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={show ? `${listId}-${active}` : undefined}
        autoComplete="off"
        disabled={!ready}
        placeholder="Search symbol or name…"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
          setOpen(true);
        }}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setActive((a) => Math.min(a + 1, results.length - 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
          else if (e.key === "Enter" && show) { e.preventDefault(); choose(results[active].id); }
          else if (e.key === "Escape") setOpen(false);
        }}
        className="w-full rounded-lg border border-line bg-surface px-3 py-2.5 text-base outline-none focus-visible:ring-2 focus-visible:ring-accent"
      />
      {show && (
        <ul id={listId} role="listbox" className="absolute z-20 mt-1 max-h-80 w-full overflow-auto rounded-lg border border-line bg-surface shadow-lg">
          {results.map((r, i) => (
            <li
              key={r.id}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => { e.preventDefault(); choose(r.id); }}
              onMouseEnter={() => setActive(i)}
              className={`flex cursor-pointer items-center justify-between gap-2 px-3 py-2 ${i === active ? "bg-accent/10" : ""}`}
            >
              <span className="min-w-0">
                <span className="font-semibold">{r.symbol}</span>{" "}
                <span className="text-xs text-muted">{r.exchange}{r.instrumentType === "index" ? " · Index" : ""}</span>
                <span className="block truncate text-sm text-muted">{r.name}</span>
              </span>
              {watched.has(r.id) && <span className="shrink-0 text-xs text-muted">In list</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
