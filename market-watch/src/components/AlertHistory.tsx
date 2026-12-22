"use client";

import { alertTitle } from "@/alerts/rules";
import { getInstrument } from "@/data/catalog";
import { formatINR } from "@/domain/money";
import { formatTimeIST } from "@/domain/time";
import { useAppStore } from "@/state/app-store";

export function AlertHistory() {
  const { history } = useAppStore();
  return (
    <section aria-labelledby="hist-h" className="space-y-2">
      <h2 id="hist-h" className="font-semibold">Alert history</h2>
      {history.length === 0 ? (
        <p className="text-sm text-muted">No alerts have fired yet.</p>
      ) : (
        <ol className="space-y-1 text-sm">
          {history.slice(0, 20).map((e) => (
            <li key={e.id} className="flex flex-wrap justify-between gap-x-2 border-b border-line py-1">
              <span>
                <span className="font-medium">{getInstrument(e.instrumentId)?.symbol ?? e.instrumentId}</span> — {alertTitle(e.kind)} {e.direction === "above" ? "≥" : "≤"} {formatINR(e.threshold)}, observed {formatINR(e.price)}
              </span>
              <time className="text-muted" dateTime={e.at}>{new Date(e.at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })} {formatTimeIST(e.at)}</time>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
