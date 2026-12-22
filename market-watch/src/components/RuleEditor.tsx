"use client";

import { useEffect, useRef, useState } from "react";
import { createRule, defaultDirection, isAlreadyPast } from "@/alerts/rules";
import { getInstrument } from "@/data/catalog";
import { formatINR, parseRupees } from "@/domain/money";
import type { AlertRule, Direction, RuleKind } from "@/domain/types";
import { useAppStore } from "@/state/app-store";

export const KIND_LABEL: Record<RuleKind, string> = { reminder: "Price reminder", target: "Target", stopLoss: "Stop loss" };

const field = "w-full rounded-lg border border-line bg-surface px-3 py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

/** Mount only while open; `rule` given means edit. */
export function RuleEditor({ instrumentId, rule, onClose }: { instrumentId: string; rule?: AlertRule; onClose: () => void }) {
  const { quotes, saveRule } = useAppStore();
  const ref = useRef<HTMLDialogElement>(null);
  const priceRef = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState<RuleKind>(rule?.kind ?? "target");
  const [direction, setDirection] = useState<Direction>(rule?.direction ?? "above");
  const [text, setText] = useState(rule ? (rule.threshold / 100).toFixed(2) : "");
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    priceRef.current?.focus();
  }, []);

  const parsed = parseRupees(text);
  const price = quotes[instrumentId]?.price;
  const past = parsed.ok && price !== undefined && isAlreadyPast({ direction, threshold: parsed.paise }, price);
  const symbol = getInstrument(instrumentId)?.symbol ?? instrumentId;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!parsed.ok) return;
    const base = rule ?? createRule({ instrumentId, kind, direction, threshold: parsed.paise }, new Date().toISOString());
    saveRule({ ...base, kind, direction, threshold: parsed.paise, firedAt: rule && rule.threshold === parsed.paise && rule.direction === direction ? rule.firedAt : undefined });
    onClose();
  };

  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="rule-h" className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-xl border border-line bg-surface p-0 text-foreground backdrop:bg-black/40">
      <form onSubmit={submit} className="space-y-4 p-5">
        <h2 id="rule-h" className="text-lg font-semibold">{rule ? "Edit" : "New"} alert for {symbol}</h2>
        {price !== undefined && <p className="text-sm text-muted">Last observed: {formatINR(price)}</p>}

        <label className="block space-y-1">
          <span className="text-sm font-medium">Type</span>
          <select className={field} value={kind} onChange={(e) => { const k = e.target.value as RuleKind; setKind(k); setDirection(defaultDirection(k)); }}>
            {(Object.keys(KIND_LABEL) as RuleKind[]).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
          </select>
        </label>

        <fieldset className="space-y-1">
          <legend className="text-sm font-medium">Alert when price goes</legend>
          <div className="flex gap-4">
            {(["above", "below"] as Direction[]).map((d) => (
              <label key={d} className="flex items-center gap-2">
                <input type="radio" name="direction" value={d} checked={direction === d} onChange={() => setDirection(d)} className="accent-[var(--accent)]" />
                {d === "above" ? "At or above" : "At or below"}
              </label>
            ))}
          </div>
        </fieldset>

        <label className="block space-y-1">
          <span className="text-sm font-medium">Price (₹)</span>
          <input
            className={field}
            inputMode="decimal"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onBlur={() => setTouched(true)}
            aria-invalid={touched && !parsed.ok}
            aria-describedby="rule-msg"
            ref={priceRef}
          />
        </label>
        <div id="rule-msg" aria-live="polite" className="min-h-5 text-sm">
          {touched && !parsed.ok && <span className="text-down">{parsed.error}</span>}
          {past && <span className="text-warn">Price is already {direction} this level. The alert fires on the next crossing.</span>}
        </div>

        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => ref.current?.close()} className="rounded-lg px-4 py-2 hover:bg-accent/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">Cancel</button>
          <button type="submit" disabled={!parsed.ok} className="rounded-lg bg-accent px-4 py-2 font-medium text-white disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2">Save</button>
        </div>
      </form>
    </dialog>
  );
}
