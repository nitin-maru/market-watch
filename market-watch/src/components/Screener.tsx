"use client";

import { useRef, useState } from "react";
import { sectorOf } from "@/data/catalog";
import { EMPTY_FORM, formFromFilters, readScreenForm, type ScreenForm } from "@/research/screen-form";
import { NEAR_52W_PCT, screen, sma50 } from "@/research/screener";
import { researchUniverse, SECTORS } from "@/research/universe";
import { useAllQuotes, useAppStore, useDailyHistories } from "@/state/app-store";
import { MoverRow } from "./Movers";
import { TextPromptDialog } from "./TextPromptDialog";

const UNIVERSE = researchUniverse();
const IDS = UNIVERSE.map((i) => i.id);

const field = "w-full rounded border border-line bg-surface px-2 py-1 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";
const chip = "rounded-full border px-2.5 py-0.5 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

export function Screener({ onSelect }: { onSelect: (id: string) => void }) {
  const { screens, saveScreen, deleteScreen } = useAppStore();
  const quotes = useAllQuotes();
  const histories = useDailyHistories(IDS);
  const [form, setForm] = useState<ScreenForm>(EMPTY_FORM);
  // Announced only when the filters change, not when prices move the count.
  const [announcement, setAnnouncement] = useState("");
  const [saving, setSaving] = useState(false);
  const saveBtn = useRef<HTMLButtonElement>(null);
  const averages = Object.fromEntries(IDS.map((id) => [id, sma50(histories[id] ?? [])]));
  const { filters, errors, canSave } = readScreenForm(form);
  const results = screen(UNIVERSE, quotes, filters, averages);
  const count = (n: number) => `${n} of ${UNIVERSE.length} match`;
  const change = (next: ScreenForm) => {
    setForm(next);
    setAnnouncement(count(screen(UNIVERSE, quotes, readScreenForm(next).filters, averages).length));
  };
  const set = (patch: Partial<ScreenForm>) => change({ ...form, ...patch });

  const text = (key: "minPrice" | "maxPrice" | "minChange" | "maxChange", label: string, placeholder: string) => (
    <label className="block min-w-0 space-y-0.5">
      <span className="text-xs font-medium">{label}</span>
      <input className={field} inputMode="decimal" placeholder={placeholder} value={form[key]} aria-invalid={!!errors[key]}
        aria-describedby={errors[key] ? `scr-${key}` : undefined} onChange={(e) => set({ [key]: e.target.value })} />
      {errors[key] && <span id={`scr-${key}`} className="block text-xs text-down">{errors[key]}</span>}
    </label>
  );

  return (
    <div className="space-y-3">
      {screens.length > 0 && (
        <div role="group" aria-label="Saved screens" className="flex flex-wrap items-center gap-1">
          <span className="text-xs text-muted">Saved:</span>
          {screens.map((s) => (
            <span key={s.id} className="flex items-center rounded-full border border-line">
              <button className={`${chip} border-0`} onClick={() => change(formFromFilters(s.filters))}>{s.name}</button>
              <button className="rounded-full px-1.5 text-xs text-muted hover:text-down focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent" aria-label={`Delete saved screen ${s.name}`} onClick={() => deleteScreen(s.id)}>✕</button>
            </span>
          ))}
        </div>
      )}

      <fieldset className="space-y-1">
        <legend className="text-xs font-medium">Sectors (any)</legend>
        <div className="flex flex-wrap gap-1">
          {SECTORS.map((s) => {
            const on = form.sectors.includes(s);
            return (
              <button key={s} aria-pressed={on} onClick={() => set({ sectors: on ? form.sectors.filter((x) => x !== s) : [...form.sectors, s] })}
                className={`${chip} ${on ? "border-accent bg-accent text-white" : "border-line hover:border-accent"}`}>
                {s}
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {text("minPrice", "Min price (₹)", "e.g. 500")}
        {text("maxPrice", "Max price (₹)", "e.g. 5,000")}
        {text("minChange", "Min change (%)", "e.g. 1")}
        {text("maxChange", "Max change (%)", "e.g. -1")}
        <label className="col-span-1 block space-y-0.5 sm:col-span-2">
          <span className="text-xs font-medium">52-week range</span>
          <select className={field} value={form.near52w} onChange={(e) => set({ near52w: e.target.value as ScreenForm["near52w"] })}>
            <option value="">Any</option>
            <option value="high">Within {NEAR_52W_PCT}% of the 52-week high</option>
            <option value="low">Within {NEAR_52W_PCT}% of the 52-week low</option>
          </select>
        </label>
        <label className="col-span-1 block space-y-0.5 sm:col-span-2">
          <span className="text-xs font-medium">50-day average</span>
          <select className={field} value={form.vsSma50} onChange={(e) => set({ vsSma50: e.target.value as ScreenForm["vsSma50"] })}>
            <option value="">Any</option>
            <option value="above">Price above its 50-day average</option>
            <option value="below">Price below its 50-day average</option>
          </select>
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button ref={saveBtn} onClick={() => setSaving(true)} disabled={!canSave} title={canSave ? undefined : "Fix the highlighted fields first"} className="rounded-lg bg-accent px-3 py-1.5 text-sm font-medium text-white disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2">Save screen</button>
        <button onClick={() => change(EMPTY_FORM)} className="rounded-lg px-3 py-1.5 text-sm hover:bg-accent/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">Clear</button>
        <span className="ml-auto text-sm text-muted">{count(results.length)}</span>
        <span aria-live="polite" className="sr-only">{announcement}</span>
      </div>

      {results.length > 0 && (
        <ol aria-label="Screener results" className="divide-y divide-line rounded-lg border border-line bg-surface px-3">
          {results.map((m) => (
            <MoverRow key={m.instrument.id} m={m} onSelect={onSelect} extra={<span className="ml-auto hidden truncate text-xs text-muted sm:inline">{sectorOf(m.instrument.id)}</span>} />
          ))}
        </ol>
      )}

      {saving && (
        <TextPromptDialog
          title="Save this screen"
          label="Name"
          hint="Saving with an existing name updates that screen."
          submitLabel="Save"
          onSubmit={(name) => saveScreen(name, filters)}
          onClose={() => {
            setSaving(false);
            requestAnimationFrame(() => saveBtn.current?.focus());
          }}
        />
      )}
    </div>
  );
}
