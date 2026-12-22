"use client";

import { useEffect, useState } from "react";
import { useAppStore } from "@/state/app-store";
import { Heatmap } from "./Heatmap";
import { Movers } from "./Movers";
import { Screener } from "./Screener";

const TABS = ["Movers", "Heatmap", "Screener"] as const;

/** Market-wide views. While open, prices stream for every instrument in the catalog. */
export function ResearchPanel({ onSelect }: { onSelect: (id: string) => void }) {
  const { setMarketWatch, ready } = useAppStore();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<(typeof TABS)[number]>("Movers");

  useEffect(() => {
    if (!open || !ready) return;
    setMarketWatch(true);
    return () => setMarketWatch(false);
  }, [open, ready, setMarketWatch]);

  return (
    <details className="rounded-lg border border-line bg-surface/50" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="cursor-pointer select-none rounded-lg px-3 py-2 font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
        Research <span className="text-sm font-normal text-muted">(demo data)</span>
      </summary>
      {open && (
        <div className="space-y-3 px-3 pb-3">
          <p className="text-xs text-muted">Informational only, demo data. Movers, heatmap and screener cover the app&apos;s ~45 demo stocks, not the whole market.</p>
          <div role="tablist" aria-label="Research views" className="flex gap-1">
            {TABS.map((t) => (
              <button key={t} role="tab" aria-selected={tab === t} aria-controls="research-panel" onClick={() => setTab(t)}
                className={`rounded px-3 py-1 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${tab === t ? "bg-accent text-white" : "hover:bg-accent/10"}`}>
                {t}
              </button>
            ))}
          </div>
          <div id="research-panel" role="tabpanel" aria-label={tab}>
            {tab === "Movers" && <Movers onSelect={onSelect} />}
            {tab === "Heatmap" && <Heatmap />}
            {tab === "Screener" && <Screener onSelect={onSelect} />}
          </div>
        </div>
      )}
    </details>
  );
}
