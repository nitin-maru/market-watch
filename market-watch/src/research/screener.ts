import { sectorOf, type Sector } from "@/data/catalog";
import type { Candle, Instrument, Quote } from "@/domain/types";
import { sma } from "./indicators";
import { quoted, type Mover } from "./movers";

export type ScreenFilters = {
  sectors?: Sector[];
  minPrice?: number; // paise, inclusive
  maxPrice?: number; // paise, inclusive
  minChangePct?: number;
  maxChangePct?: number;
  near52w?: "high" | "low";
  vsSma50?: "above" | "below";
};

/** "Near" a 52-week extreme means within this percentage of it. */
export const NEAR_52W_PCT = 5;

/** The latest 50-day simple moving average of closes, or null with fewer than 50 candles. */
export function sma50(history: Candle[]): number | null {
  return history.length < 50 ? null : sma(history.slice(-50).map((c) => c.close), 50).at(-1) ?? null;
}

function passes(m: Mover, f: ScreenFilters, avg: number | null | undefined): boolean {
  const { price, high52w, low52w } = m.quote;
  if (f.sectors?.length && !f.sectors.includes(sectorOf(m.instrument.id)!)) return false;
  if (f.minPrice !== undefined && price < f.minPrice) return false;
  if (f.maxPrice !== undefined && price > f.maxPrice) return false;
  if (f.minChangePct !== undefined && m.changePct < f.minChangePct) return false;
  if (f.maxChangePct !== undefined && m.changePct > f.maxChangePct) return false;
  if (f.near52w === "high" && (high52w === undefined || price < high52w * (1 - NEAR_52W_PCT / 100))) return false;
  if (f.near52w === "low" && (low52w === undefined || price > low52w * (1 + NEAR_52W_PCT / 100))) return false;
  if (f.vsSma50 && (avg === null || avg === undefined)) return false;
  if (f.vsSma50 === "above" && !(price > avg!)) return false;
  if (f.vsSma50 === "below" && !(price < avg!)) return false;
  return true;
}

/** Quoted instruments matching every filter, biggest % gain first (ties by id). */
export function screen(
  universe: Instrument[],
  quotes: Readonly<Record<string, Quote>>,
  filters: ScreenFilters,
  sma50ById: Readonly<Record<string, number | null>>,
): Mover[] {
  return quoted(universe, quotes)
    .filter((m) => passes(m, filters, sma50ById[m.instrument.id]))
    .sort((a, b) => b.changePct - a.changePct || (a.instrument.id < b.instrument.id ? -1 : 1));
}

export type SavedScreen = { id: string; name: string; filters: ScreenFilters; createdAt: string };

export const MAX_SCREENS = 10;
export const MAX_SCREEN_NAME = 30;

/** Save filters under a name; an existing name (any case) is overwritten in place. */
export function saveScreen(
  screens: SavedScreen[],
  name: string,
  filters: ScreenFilters,
  id: string,
  at: string,
): { ok: true; screens: SavedScreen[] } | { ok: false; error: string } {
  const n = name.trim();
  if (!n) return { ok: false, error: "Give the screen a name." };
  if (n.length > MAX_SCREEN_NAME) return { ok: false, error: `Use ${MAX_SCREEN_NAME} characters or fewer.` };
  const existing = screens.find((s) => s.name.toLowerCase() === n.toLowerCase());
  if (existing) return { ok: true, screens: screens.map((s) => (s === existing ? { ...s, filters } : s)) };
  if (screens.length >= MAX_SCREENS) return { ok: false, error: `You can save up to ${MAX_SCREENS} screens.` };
  return { ok: true, screens: [...screens, { id, name: n, filters, createdAt: at }] };
}

export function deleteScreen(screens: SavedScreen[], id: string): SavedScreen[] {
  return screens.some((s) => s.id === id) ? screens.filter((s) => s.id !== id) : screens;
}
