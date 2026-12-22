import type { Sector } from "@/data/catalog";
import { parseRupees } from "@/domain/money";
import type { ScreenFilters } from "./screener";

/** The screener form as typed (text fields stay strings until read). */
export type ScreenForm = {
  sectors: Sector[];
  minPrice: string;
  maxPrice: string;
  minChange: string;
  maxChange: string;
  near52w: "" | "high" | "low";
  vsSma50: "" | "above" | "below";
};

export const EMPTY_FORM: ScreenForm = { sectors: [], minPrice: "", maxPrice: "", minChange: "", maxChange: "", near52w: "", vsSma50: "" };

type FormErrors = Partial<Record<"minPrice" | "maxPrice" | "minChange" | "maxChange", string>>;

/** Turn the form into filters. Unreadable fields are reported, left out, and block saving. */
export function readScreenForm(f: ScreenForm): { filters: ScreenFilters; errors: FormErrors; canSave: boolean } {
  const filters: ScreenFilters = {};
  const errors: FormErrors = {};
  if (f.sectors.length) filters.sectors = f.sectors;
  for (const [key, target] of [["minPrice", "minPrice"], ["maxPrice", "maxPrice"]] as const) {
    if (!f[key].trim()) continue;
    const r = parseRupees(f[key]);
    if (r.ok && r.paise > 0) filters[target] = r.paise;
    else errors[key] = "Enter a price like 1,250.50";
  }
  for (const [key, target] of [["minChange", "minChangePct"], ["maxChange", "maxChangePct"]] as const) {
    if (!f[key].trim()) continue;
    const n = Number(f[key].trim().replace("%", ""));
    if (Number.isFinite(n) && n >= -100 && n <= 10_000) filters[target] = n;
    else errors[key] = "Enter a percentage like 1.5 or -2";
  }
  if (f.near52w) filters.near52w = f.near52w;
  if (f.vsSma50) filters.vsSma50 = f.vsSma50;
  return { filters, errors, canSave: Object.keys(errors).length === 0 };
}

/** Fill the form from saved filters (prices back to rupees). */
export function formFromFilters(x: ScreenFilters): ScreenForm {
  const rupees = (p?: number) => (p === undefined ? "" : (p / 100).toFixed(2));
  const num = (n?: number) => (n === undefined ? "" : String(n));
  return {
    sectors: x.sectors ?? [], minPrice: rupees(x.minPrice), maxPrice: rupees(x.maxPrice),
    minChange: num(x.minChangePct), maxChange: num(x.maxChangePct), near52w: x.near52w ?? "", vsSma50: x.vsSma50 ?? "",
  };
}
