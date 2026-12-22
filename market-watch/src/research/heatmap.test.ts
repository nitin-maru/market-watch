import { expect, test } from "bun:test";
import type { Candle } from "@/domain/types";
import { demoWeight, heatLevel, heatmap } from "./heatmap";
import { byId, quote } from "./fixtures.test-util";
import { INSTRUMENTS } from "@/data/catalog";

const get = (id: string) => INSTRUMENTS.find((i) => i.id === id)!;
const TCS = get("NSE:TCS"), INFY = get("NSE:INFY"), SBIN = get("NSE:SBIN"), ICICI = get("NSE:ICICIBANK");
const q = (id: string, price: number) => ({ ...quote("X", price), instrumentId: id });

test("sector change is weight-averaged and tiles are ordered by weight", () => {
  const quotes = byId([q("NSE:TCS", 10200), q("NSE:INFY", 9900)]);
  const [it] = heatmap([TCS, INFY], quotes, { "NSE:TCS": 1, "NSE:INFY": 3 });
  expect(it.sector).toBe("IT");
  expect(it.changePct).toBeCloseTo((2 * 1 + -1 * 3) / 4, 9);
  expect(it.tiles.map((t) => t.instrument.id)).toEqual(["NSE:INFY", "NSE:TCS"]);
});

test("zero weights: tiles still shown, sector uses the plain average", () => {
  const [it] = heatmap([TCS, INFY], byId([q("NSE:TCS", 10200), q("NSE:INFY", 9900)]), {});
  expect(it.tiles.length).toBe(2);
  expect(it.changePct).toBeCloseTo(0.5, 9);
});

test("sectors without quotes are omitted; larger sectors first", () => {
  const quotes = byId([q("NSE:TCS", 10000), q("NSE:SBIN", 10000), q("NSE:ICICIBANK", 10000)]);
  const out = heatmap([TCS, INFY, SBIN, ICICI], quotes, { "NSE:TCS": 1, "NSE:SBIN": 5, "NSE:ICICIBANK": 5 });
  expect(out.map((s) => s.sector)).toEqual(["Banking", "IT"]);
  expect(heatmap([TCS], {}, {})).toEqual([]);
});

test("heatLevel buckets", () => {
  expect([0.2, -0.25, 0.25, 0.5, 1.5, 2.5, -1, -2.5].map(heatLevel)).toEqual([0, 0, 0, 1, 2, 3, -1, -3]);
});

test("demoWeight is average close × volume over the last 20 candles", () => {
  const c = (close: number, volume: number): Candle => ({ date: "2026-12-01", open: close, high: close, low: close, close, volume });
  expect(demoWeight([c(100, 10), c(200, 10)])).toBe(1500);
  expect(demoWeight([])).toBe(0);
  expect(demoWeight([c(1_000_000, 1), ...Array.from({ length: 20 }, () => c(1, 1))])).toBe(1);
});
