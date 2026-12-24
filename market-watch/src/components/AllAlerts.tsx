"use client";

import { useRef, useState } from "react";
import { describeCondition } from "@/alerts/conditions";
import { alertFilters, selectRules, type AlertFilter } from "@/alerts/groups";
import { ruleStatus } from "@/alerts/messages";
import { getInstrument } from "@/data/catalog";
import { useAppStore, useNow } from "@/state/app-store";
import { ConfirmDialog } from "./ConfirmDialog";
import { KIND_LABEL } from "./RuleEditor";
import { useReturnFocus } from "./use-return-focus";

const btn = "rounded px-2 py-1 text-sm hover:bg-accent/10 disabled:opacity-40 disabled:hover:bg-transparent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";
const keyOf = (f: AlertFilter) => JSON.stringify(f);

/** Every alert in one place, grouped by list, tag or sector, with actions for the whole group. */
export function AllAlerts({ onSelect }: { onSelect: (id: string) => void }) {
  const { rules, lists, setRulesEnabled, deleteRules, rearm } = useAppStore();
  const now = useNow();
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState(keyOf({ kind: "all" }));
  const [announcement, setAnnouncement] = useState("");
  const [confirming, setConfirming] = useState(false);
  const deleteBtn = useRef<HTMLButtonElement>(null);
  const focus = useReturnFocus(deleteBtn);

  const filters = alertFilters(rules, lists);
  // A group that no longer has alerts (or no longer exists) falls back to All.
  const current = filters.find((f) => keyOf(f.filter) === key) ?? filters[0];
  const shown = selectRules(rules, lists, current.filter);
  const enabled = shown.filter((r) => r.enabled).length;
  const paused = shown.length - enabled;
  const ids = shown.map((r) => r.id);
  const what = current.filter.kind === "all" ? "every alert" : `the alerts in “${current.label}”`;

  const choose = (f: (typeof filters)[number]) => {
    setKey(keyOf(f.filter));
    setAnnouncement(`${f.label}: ${f.count} ${f.count === 1 ? "alert" : "alerts"}`);
  };

  return (
    <details className="rounded-lg border border-line bg-surface/50" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="cursor-pointer select-none rounded-lg px-3 py-2 font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
        All alerts <span className="text-sm font-normal text-muted">({rules.length})</span>
      </summary>
      {open && (
        <div className="space-y-3 px-3 pb-3">
          {rules.length === 0 ? (
            <p className="text-sm text-muted">No alerts yet. Select a stock and use “+ Add alert”.</p>
          ) : (
            <>
              <div role="group" aria-label="Show alerts for" className="flex flex-wrap gap-1.5">
                {filters.map((f) => (
                  <button
                    key={keyOf(f.filter)}
                    aria-pressed={f === current}
                    onClick={() => choose(f)}
                    className={`rounded-full border px-2.5 py-1 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${f === current ? "border-accent bg-accent text-white" : "border-line hover:bg-accent/10"}`}
                  >
                    {f.label} <span className={f === current ? "" : "text-muted"}>{f.count}</span>
                  </button>
                ))}
              </div>
              <p aria-live="polite" className="sr-only">{announcement}</p>

              <div className="flex flex-wrap gap-1">
                <button className={btn} disabled={!enabled} onClick={() => setRulesEnabled(ids, false)}>Pause all ({enabled})</button>
                <button className={btn} disabled={!paused} onClick={() => setRulesEnabled(ids, true)}>Resume all ({paused})</button>
                <button
                  ref={deleteBtn}
                  className={`${btn} text-down`}
                  onClick={() => {
                    focus.remember();
                    setConfirming(true);
                  }}
                >
                  Delete all ({shown.length})…
                </button>
              </div>

              <ul className="space-y-1">
                {shown.map((r) => {
                  const symbol = getInstrument(r.instrumentId)?.symbol ?? r.instrumentId;
                  return (
                    <li key={r.id} className={`flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1 border-b border-line py-1.5 text-sm ${r.enabled ? "" : "opacity-70"}`}>
                      <span className="min-w-0">
                        <button className="rounded font-medium underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent" onClick={() => onSelect(r.instrumentId)} aria-label={`Show ${symbol}`}>
                          {symbol}
                        </button>{" "}
                        {KIND_LABEL[r.kind]} <span className="text-muted">{describeCondition(r.condition)}</span>
                      </span>
                      <span className="flex items-center gap-1">
                        <span className={`text-xs font-semibold ${r.firedAt ? "text-accent" : "text-muted"}`}>{ruleStatus(r, now)}</span>
                        {r.firedAt && <button className={btn} onClick={() => rearm(r.id)} aria-label={`Re-arm ${symbol} alert`}>Re-arm</button>}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </div>
      )}
      {confirming && (
        <ConfirmDialog
          title={`Delete ${shown.length} ${shown.length === 1 ? "alert" : "alerts"}?`}
          detail={`This deletes ${what} (${shown.length}), and their notes. This can't be undone.`}
          confirmLabel={`Delete ${shown.length}`}
          onConfirm={() => {
            deleteRules(ids);
            setConfirming(false);
            focus.restore();
          }}
          onCancel={() => {
            setConfirming(false);
            focus.restore();
          }}
        />
      )}
    </details>
  );
}
