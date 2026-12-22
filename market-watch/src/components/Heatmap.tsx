"use client";

import { heatLevel, heatmap, demoWeight } from "@/research/heatmap";
import { researchUniverse } from "@/research/universe";
import { useAllQuotes, useDailyHistories } from "@/state/app-store";
import { Change } from "./Change";

const UNIVERSE = researchUniverse();
const IDS = UNIVERSE.map((i) => i.id);
const BG = { "-3": "bg-[var(--heat-n3)]", "-2": "bg-[var(--heat-n2)]", "-1": "bg-[var(--heat-n1)]", "0": "bg-[var(--heat-0)]", "1": "bg-[var(--heat-p1)]", "2": "bg-[var(--heat-p2)]", "3": "bg-[var(--heat-p3)]" } as const;

export function Heatmap() {
  const quotes = useAllQuotes();
  const histories = useDailyHistories(IDS);
  const weights = Object.fromEntries(IDS.map((id) => [id, demoWeight(histories[id] ?? [])]));
  const sectors = heatmap(UNIVERSE, quotes, weights);
  if (sectors.length === 0) return <p className="text-sm text-muted">Waiting for prices…</p>;
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        {sectors.map((s) => {
          const max = Math.max(...s.tiles.map((t) => t.weight), 1);
          return (
            <section key={s.sector} aria-label={`${s.sector}, ${s.changePct >= 0 ? "up" : "down"} ${Math.abs(s.changePct).toFixed(2)}% on average`} className="min-w-0">
              <h3 className="mb-1 flex items-baseline justify-between gap-2 text-xs font-semibold">
                <span className="truncate">{s.sector}</span>
                <span className="text-xs"><Change pct={s.changePct} /></span>
              </h3>
              <ul className="flex flex-wrap gap-1">
                {s.tiles.map((t) => (
                  <li
                    key={t.instrument.id}
                    style={{ flexGrow: Math.max(1, Math.round((10 * t.weight) / max)) }}
                    className={`min-w-[4.5rem] basis-[4.5rem] rounded px-1.5 py-1 text-center ${BG[String(heatLevel(t.changePct)) as keyof typeof BG]}`}
                  >
                    <span className="block truncate text-xs font-semibold">{t.instrument.symbol}</span>
                    <span className="block text-[11px]"><Change pct={t.changePct} /></span>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
      <p className="text-xs text-muted">Tile size: average daily traded value over the last 20 sessions (demo data, not market capitalisation). Colour and ▲/▼ show today&apos;s change.</p>
    </div>
  );
}
