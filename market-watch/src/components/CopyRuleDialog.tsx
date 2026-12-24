"use client";

import { useEffect, useRef, useState } from "react";
import { describeCondition } from "@/alerts/conditions";
import { getInstrument, searchInstruments } from "@/data/catalog";
import type { AlertRule } from "@/domain/types";

const field = "w-full rounded-lg border border-line bg-surface px-3 py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

/** Pick another instrument to copy an alert to. Mount only while open. */
export function CopyRuleDialog({ rule, onPick, onClose }: { rule: AlertRule; onPick: (instrumentId: string) => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const from = getInstrument(rule.instrumentId)?.symbol ?? rule.instrumentId;
  const results = query.trim() ? searchInstruments(query, 8).filter((i) => i.id !== rule.instrumentId) : [];

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    input.current?.focus();
  }, []);

  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="copy-h" className="m-auto w-[min(24rem,calc(100vw-2rem))] rounded-xl border border-line bg-surface p-0 text-foreground backdrop:bg-black/40">
      <div className="space-y-3 p-5">
        <h2 id="copy-h" className="text-lg font-semibold">Copy alert to another stock</h2>
        <p className="text-sm text-muted">
          {from}: {describeCondition(rule.condition)}.
          {rule.condition.type === "price" && " A price level is moved to the same % distance from the other stock's price; you can check it before saving."}
        </p>
        <label className="block space-y-1">
          <span className="text-sm font-medium">Stock</span>
          <input ref={input} className={field} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search, e.g. INFY" aria-describedby="copy-count" />
        </label>
        <p id="copy-count" aria-live="polite" className="sr-only">{query.trim() ? `${results.length} results` : ""}</p>
        <ul className="max-h-60 space-y-1 overflow-y-auto">
          {results.map((i) => (
            <li key={i.id}>
              <button
                className="flex w-full justify-between rounded-lg px-3 py-2 text-left hover:bg-accent/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                onClick={() => {
                  onPick(i.id);
                  ref.current?.close();
                }}
              >
                <span className="font-medium">{i.symbol}</span>
                <span className="truncate pl-2 text-sm text-muted">{i.name} · {i.exchange}</span>
              </button>
            </li>
          ))}
        </ul>
        <div className="flex justify-end">
          <button type="button" onClick={() => ref.current?.close()} className="rounded-lg px-4 py-2 hover:bg-accent/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">Cancel</button>
        </div>
      </div>
    </dialog>
  );
}
