import { sectorOf, type Sector } from "@/data/catalog";
import type { Candle, Instrument, Quote } from "@/domain/types";
import { quoted } from "./movers";
import { SECTORS } from "./universe";

/** Demo stand-in for company size: average daily traded value (close × volume) over the last 20 sessions. */
export function demoWeight(history: Candle[]): number {
  const recent = history.slice(-20);
  return recent.length ? recent.reduce((s, c) => s + c.close * c.volume, 0) / recent.length : 0;
}

export type HeatTile = { instrument: Instrument; changePct: number; weight: number };
export type HeatSector = { sector: Sector; changePct: number; tiles: HeatTile[] };

/** Quoted instruments grouped by sector. Sector change is weight-averaged (plain average if all weights are 0). */
export function heatmap(
  universe: Instrument[],
  quotes: Readonly<Record<string, Quote>>,
  weights: Readonly<Record<string, number>>,
): HeatSector[] {
  const groups = new Map<Sector, HeatTile[]>();
  for (const m of quoted(universe, quotes)) {
    const sector = sectorOf(m.instrument.id);
    if (!sector) continue;
    const tile = { instrument: m.instrument, changePct: m.changePct, weight: Math.max(0, weights[m.instrument.id] ?? 0) };
    groups.set(sector, [...(groups.get(sector) ?? []), tile]);
  }
  const total = (tiles: HeatTile[]) => tiles.reduce((s, t) => s + t.weight, 0);
  return [...groups]
    .map(([sector, tiles]) => {
      const w = total(tiles);
      const changePct = w > 0
        ? tiles.reduce((s, t) => s + t.changePct * t.weight, 0) / w
        : tiles.reduce((s, t) => s + t.changePct, 0) / tiles.length;
      return { sector, changePct, tiles: [...tiles].sort((a, b) => b.weight - a.weight) };
    })
    .sort((a, b) => total(b.tiles) - total(a.tiles) || SECTORS.indexOf(a.sector) - SECTORS.indexOf(b.sector));
}

/** Colour bucket for a % change: 0 within ±0.25%, then ±1 up to 1%, ±2 up to 2%, ±3 beyond. */
export function heatLevel(changePct: number): -3 | -2 | -1 | 0 | 1 | 2 | 3 {
  const a = Math.abs(changePct);
  const level = a <= 0.25 ? 0 : a <= 1 ? 1 : a <= 2 ? 2 : 3;
  return (changePct < 0 && level ? -level : level) as -3 | -2 | -1 | 0 | 1 | 2 | 3;
}
