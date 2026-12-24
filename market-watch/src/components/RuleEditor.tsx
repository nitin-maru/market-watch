"use client";

import { useEffect, useRef, useState } from "react";
import type { ConditionType, MaPeriod } from "@/alerts/conditions";
import { CONDITION_LABEL, formFromRule, readRuleForm, showErrorsAtOpen, type RuleForm } from "@/alerts/rule-form";
import { createRule, defaultDirection, isAlreadyPast, priceFromNow } from "@/alerts/rules";
import { getInstrument } from "@/data/catalog";
import { formatINR } from "@/domain/money";
import { istDate } from "@/domain/time";
import type { AlertRule, Direction, RuleKind } from "@/domain/types";
import { useAppStore, useDayContext, useNow, useQuote } from "@/state/app-store";

export const KIND_LABEL: Record<RuleKind, string> = { reminder: "Price reminder", target: "Target", stopLoss: "Stop loss" };

const field = "w-full rounded-lg border border-line bg-surface px-3 py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";
const chip = "rounded-full border border-line px-2.5 py-1 text-xs hover:bg-accent/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

const DIRECTION_WORDS: Partial<Record<ConditionType, [string, string]>> = {
  percentChange: ["Rises", "Falls"],
  rsiLevel: ["Rises to", "Falls to"],
  price: ["At or above", "At or below"],
};
const REPEAT_LABEL: Record<RuleForm["repeat"], string> = { "": "Off (fire once)", "5": "5 minutes", "15": "15 minutes", "60": "1 hour", "1440": "Next day" };
const PRICE_CHIPS = [5, -5, 10, -10];
const PCT_CHIPS: [number, Direction][] = [[2, "above"], [2, "below"], [5, "above"], [5, "below"]];

/** Mount only while open; `rule` given means edit; `defaults` pre-fill a new alert (chart click, copy). */
export function RuleEditor({ instrumentId, rule, defaults, onClose }: { instrumentId: string; rule?: AlertRule; defaults?: Partial<RuleForm>; onClose: () => void }) {
  const { saveRule } = useAppStore();
  const quote = useQuote(instrumentId);
  const ctx = useDayContext(instrumentId);
  const today = istDate(useNow());
  const ref = useRef<HTMLDialogElement>(null);
  const firstRef = useRef<HTMLSelectElement>(null);
  const [form, setForm] = useState<RuleForm>(() => formFromRule(rule, defaults));
  const [touched, setTouched] = useState(false);
  // An alert that opens already invalid (past its Valid until date) says why straight away.
  const invalidAtOpen = rule !== undefined && showErrorsAtOpen(formFromRule(rule), today);
  const set = (patch: Partial<RuleForm>) => setForm((f) => ({ ...f, ...patch }));

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    firstRef.current?.focus();
  }, []);

  const read = readRuleForm(form, today);
  const errors = read.ok || !(touched || invalidAtOpen) ? {} : read.errors;
  const past = read.ok && quote !== undefined && isAlreadyPast(read.value.condition, quote, ctx);
  const symbol = getInstrument(instrumentId)?.symbol ?? instrumentId;
  const words = DIRECTION_WORDS[form.type] ?? ["Above", "Below"];

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!read.ok) return;
    const v = read.value;
    saveRule(rule ? { ...rule, kind: v.kind, condition: v.condition, validUntil: v.validUntil, repeat: v.repeat } : createRule({ instrumentId, ...v }, new Date().toISOString()));
    onClose();
  };

  const error = (k: keyof RuleForm) =>
    errors[k] ? (
      <span id={`rule-${k}-err`} className="text-sm text-down">
        {errors[k]}
      </span>
    ) : null;
  const input = (k: "price" | "pct" | "level" | "multiple", label: string) => (
    <label className="block space-y-1">
      <span className="text-sm font-medium">{label}</span>
      <input
        className={field}
        inputMode="decimal"
        value={form[k]}
        onChange={(e) => {
          const v = e.target.value;
          // Typing a minus in the % field means a fall: keep the radio in step with what will be saved.
          set(k === "pct" && /^\s*[-−]/.test(v) ? { pct: v, direction: "below" } : { [k]: v });
        }}
        onBlur={() => setTouched(true)}
        aria-invalid={!!errors[k]}
        aria-describedby={errors[k] ? `rule-${k}-err` : undefined}
      />
      {error(k)}
    </label>
  );

  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="rule-h" className="m-auto max-h-[calc(100vh-2rem)] w-[min(28rem,calc(100vw-2rem))] overflow-y-auto rounded-xl border border-line bg-surface p-0 text-foreground backdrop:bg-black/40">
      <form onSubmit={submit} className="space-y-4 p-5">
        <h2 id="rule-h" className="text-lg font-semibold">{rule ? "Edit" : "New"} alert for {symbol}</h2>
        {quote && <p className="text-sm text-muted">Last observed: {formatINR(quote.price)} (demo data)</p>}

        <div className="grid grid-cols-2 gap-3">
          <label className="block space-y-1">
            <span className="text-sm font-medium">Type</span>
            <select ref={firstRef} className={field} value={form.kind} onChange={(e) => { const k = e.target.value as RuleKind; set({ kind: k, direction: defaultDirection(k) }); }}>
              {(Object.keys(KIND_LABEL) as RuleKind[]).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
            </select>
          </label>
          <label className="block space-y-1">
            <span className="text-sm font-medium">Condition</span>
            <select className={field} value={form.type} onChange={(e) => set({ type: e.target.value as ConditionType })}>
              {(Object.keys(CONDITION_LABEL) as ConditionType[]).map((t) => <option key={t} value={t}>{CONDITION_LABEL[t]}</option>)}
            </select>
          </label>
        </div>

        {form.type !== "volumeSpike" && (
          <fieldset className="space-y-1">
            <legend className="text-sm font-medium">Alert when it</legend>
            <div className="flex flex-wrap gap-4">
              {(["above", "below"] as Direction[]).map((d, i) => (
                <label key={d} className="flex items-center gap-2">
                  <input type="radio" name="direction" value={d} checked={form.direction === d} onChange={() => set({ direction: d })} className="accent-[var(--accent)]" />
                  {words[i]}
                  {form.type === "prevDayBreak" && (d === "above" ? " yesterday's high" : " yesterday's low")}
                  {form.type === "week52Break" && (d === "above" ? " the 52-week high" : " the 52-week low")}
                  {form.type === "maCross" && " the average"}
                </label>
              ))}
            </div>
          </fieldset>
        )}

        {form.type === "price" && (
          <div className="space-y-2">
            {input("price", "Price (₹)")}
            {quote && (
              <div className="flex flex-wrap gap-1.5" aria-label="Quick prices">
                {PRICE_CHIPS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    className={chip}
                    aria-label={`Set price ${Math.abs(p)}% ${p > 0 ? "above" : "below"} now`}
                    onClick={() => set({ price: (priceFromNow(quote.price, p) / 100).toFixed(2), direction: p > 0 ? "above" : "below" })}
                  >
                    {p > 0 ? "+" : "−"}{Math.abs(p)}% from now
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        {form.type === "percentChange" && (
          <div className="space-y-2">
            {input("pct", "Change from previous close (%)")}
            <div className="flex flex-wrap gap-1.5" aria-label="Quick percentages">
              {PCT_CHIPS.map(([n, d]) => (
                <button key={`${n}${d}`} type="button" className={chip} aria-label={`${d === "above" ? "Rises" : "Falls"} ${n}%`} onClick={() => set({ pct: String(n), direction: d })}>
                  {d === "above" ? "+" : "−"}{n}%
                </button>
              ))}
            </div>
          </div>
        )}
        {form.type === "maCross" && (
          <label className="block space-y-1">
            <span className="text-sm font-medium">Average</span>
            <select className={field} value={form.period} onChange={(e) => set({ period: Number(e.target.value) as MaPeriod })}>
              {([20, 50, 200] as MaPeriod[]).map((p) => <option key={p} value={p}>{p}-day</option>)}
            </select>
          </label>
        )}
        {form.type === "rsiLevel" && input("level", "RSI(14) level (1–99)")}
        {form.type === "volumeSpike" && input("multiple", "Times its 20-day average volume")}
        {form.type !== "price" && form.type !== "percentChange" && <p className="text-xs text-muted">Levels come from completed demo trading days.</p>}

        <div className="grid grid-cols-2 gap-3">
          <label className="block space-y-1">
            <span className="text-sm font-medium">Valid until (optional)</span>
            <input
              type="date"
              className={field}
              min={today}
              value={form.validUntil}
              onChange={(e) => set({ validUntil: e.target.value })}
              aria-invalid={!!errors.validUntil}
              aria-describedby={errors.validUntil ? "rule-validUntil-err" : undefined}
            />
            {error("validUntil")}
          </label>
          <label className="block space-y-1">
            <span className="text-sm font-medium">Repeat after firing</span>
            <select className={field} value={form.repeat} onChange={(e) => set({ repeat: e.target.value as RuleForm["repeat"] })}>
              {(Object.keys(REPEAT_LABEL) as RuleForm["repeat"][]).map((r) => <option key={r} value={r}>{REPEAT_LABEL[r]}</option>)}
            </select>
          </label>
        </div>

        <div aria-live="polite" className="min-h-5 text-sm">
          {past && <span className="text-warn">This is already true now. The alert fires on the next crossing.</span>}
        </div>

        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => ref.current?.close()} className="rounded-lg px-4 py-2 hover:bg-accent/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">Cancel</button>
          <button type="submit" disabled={!read.ok} className="rounded-lg bg-accent px-4 py-2 font-medium text-white disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2">Save</button>
        </div>
      </form>
    </dialog>
  );
}
