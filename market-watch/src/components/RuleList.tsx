"use client";

import { useState } from "react";
import { getInstrument } from "@/data/catalog";
import { formatINR } from "@/domain/money";
import { formatTimeIST } from "@/domain/time";
import type { AlertRule } from "@/domain/types";
import { useAppStore } from "@/state/app-store";
import { KIND_LABEL, RuleEditor } from "./RuleEditor";

const btn = "rounded px-2 py-1 text-sm hover:bg-accent/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

export function RuleList({ instrumentId }: { instrumentId: string }) {
  const { rules, toggleRule, deleteRule, rearm, bookmarkRule } = useAppStore();
  const [editing, setEditing] = useState<AlertRule | "new" | null>(null);
  const mine = rules
    .filter((r) => r.instrumentId === instrumentId)
    .sort((a, b) => Number(b.bookmarked) - Number(a.bookmarked) || a.createdAt.localeCompare(b.createdAt));
  const symbol = getInstrument(instrumentId)?.symbol ?? instrumentId;

  return (
    <section aria-labelledby="rules-h" className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 id="rules-h" className="font-semibold">Alerts for {symbol}</h2>
        <button className="rounded-lg bg-accent px-3 py-1.5 text-sm font-medium text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2" onClick={() => setEditing("new")}>
          + Add alert
        </button>
      </div>
      {mine.length === 0 ? (
        <p className="text-sm text-muted">No alerts yet.</p>
      ) : (
        <ul className="space-y-2">
          {mine.map((r) => {
            const status = r.firedAt ? `Fired ${formatTimeIST(r.firedAt)} IST` : r.enabled ? "Watching" : "Paused";
            return (
              <li key={r.id} className={`rounded-lg border border-line bg-surface px-3 py-2 ${!r.enabled ? "opacity-70" : ""}`}>
                <div className="flex flex-wrap items-baseline justify-between gap-1">
                  <span>
                    {r.bookmarked && <span aria-label="Bookmarked">🔖 </span>}
                    <span className="font-medium">{KIND_LABEL[r.kind]}</span>{" "}
                    <span className="text-muted">{r.direction === "above" ? "≥" : "≤"}</span>{" "}
                    <span className="font-mono tabular-nums">{formatINR(r.threshold)}</span>
                  </span>
                  <span className={`text-xs font-semibold ${r.firedAt ? "text-accent" : "text-muted"}`}>{status}</span>
                </div>
                <div className="mt-1 flex flex-wrap gap-1">
                  {r.firedAt ? (
                    <button className={btn} onClick={() => rearm(r.id)}>Re-arm</button>
                  ) : (
                    <button className={btn} onClick={() => toggleRule(r.id, !r.enabled)}>{r.enabled ? "Pause" : "Resume"}</button>
                  )}
                  <button className={btn} onClick={() => setEditing(r)}>Edit</button>
                  <button className={btn} aria-pressed={r.bookmarked} onClick={() => bookmarkRule(r.id, !r.bookmarked)}>{r.bookmarked ? "Unbookmark" : "Bookmark"}</button>
                  <button className={btn} onClick={() => deleteRule(r.id)}>Delete</button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {editing && <RuleEditor instrumentId={instrumentId} rule={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
    </section>
  );
}
