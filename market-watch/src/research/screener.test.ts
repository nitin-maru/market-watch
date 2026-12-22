import { describe, expect, test } from "bun:test";
import { INSTRUMENTS } from "@/data/catalog";
import type { Candle } from "@/domain/types";
import { byId, quote } from "./fixtures.test-util";
import { deleteScreen, MAX_SCREENS, saveScreen, screen, sma50, type SavedScreen } from "./screener";

const get = (id: string) => INSTRUMENTS.find((i) => i.id === id)!;
const U = ["NSE:TCS", "NSE:INFY", "NSE:SBIN", "NSE:ITC"].map(get);
const q = (id: string, price: number, extra = {}) => ({ ...quote("X", price, extra), instrumentId: id });
const QUOTES = byId([
  q("NSE:TCS", 10300, { high52w: 10500, low52w: 8000 }),
  q("NSE:INFY", 9800, { high52w: 12000, low52w: 9700 }),
  q("NSE:SBIN", 10100, { high52w: 10200, low52w: 9000 }),
  q("NSE:ITC", 10000),
]);
const SMA = { "NSE:TCS": 10000, "NSE:INFY": 10000, "NSE:SBIN": null, "NSE:ITC": 9000 };
const ids = (r: { instrument: { id: string } }[]) => r.map((m) => m.instrument.id);

describe("screen", () => {
  test("no filters: every quoted instrument, by % change desc", () => {
    expect(ids(screen(U, QUOTES, {}, SMA))).toEqual(["NSE:TCS", "NSE:SBIN", "NSE:ITC", "NSE:INFY"]);
    expect(screen(U, {}, {}, SMA)).toEqual([]);
  });
  test("sector", () => {
    expect(ids(screen(U, QUOTES, { sectors: ["IT"] }, SMA))).toEqual(["NSE:TCS", "NSE:INFY"]);
  });
  test("price band is inclusive and in paise", () => {
    expect(ids(screen(U, QUOTES, { minPrice: 10000, maxPrice: 10100 }, SMA))).toEqual(["NSE:SBIN", "NSE:ITC"]);
  });
  test("% change bounds are inclusive", () => {
    expect(ids(screen(U, QUOTES, { minChangePct: 1 }, SMA))).toEqual(["NSE:TCS", "NSE:SBIN"]);
    expect(ids(screen(U, QUOTES, { maxChangePct: 0 }, SMA))).toEqual(["NSE:ITC", "NSE:INFY"]);
  });
  test("near the 52-week high/low (within 5%); missing range excludes", () => {
    expect(ids(screen(U, QUOTES, { near52w: "high" }, SMA))).toEqual(["NSE:TCS", "NSE:SBIN"]);
    expect(ids(screen(U, QUOTES, { near52w: "low" }, SMA))).toEqual(["NSE:INFY"]);
  });
  test("versus the 50-day average; null average excludes", () => {
    expect(ids(screen(U, QUOTES, { vsSma50: "above" }, SMA))).toEqual(["NSE:TCS", "NSE:ITC"]);
    expect(ids(screen(U, QUOTES, { vsSma50: "below" }, SMA))).toEqual(["NSE:INFY"]);
  });
  test("filters combine with AND", () => {
    expect(ids(screen(U, QUOTES, { sectors: ["IT"], vsSma50: "above" }, SMA))).toEqual(["NSE:TCS"]);
  });
});

test("sma50 needs 50 candles", () => {
  const c = (close: number): Candle => ({ date: "2026-01-01", open: close, high: close, low: close, close, volume: 1 });
  expect(sma50(Array.from({ length: 49 }, (_, i) => c(i + 1)))).toBeNull();
  expect(sma50(Array.from({ length: 50 }, (_, i) => c(i + 1)))).toBe(25.5);
});

describe("saved screens", () => {
  const at = "2026-12-22T00:00:00.000Z";
  test("name is required and at most 30 characters", () => {
    expect(saveScreen([], "  ", {}, "s1", at)).toEqual({ ok: false, error: "Give the screen a name." });
    expect(saveScreen([], "x".repeat(31), {}, "s1", at)).toEqual({ ok: false, error: "Use 30 characters or fewer." });
  });
  test("up to 10 screens", () => {
    const ten: SavedScreen[] = Array.from({ length: MAX_SCREENS }, (_, i) => ({ id: `s${i}`, name: `S${i}`, filters: {}, createdAt: at }));
    expect(saveScreen(ten, "Eleven", {}, "x", at)).toEqual({ ok: false, error: "You can save up to 10 screens." });
  });
  test("saving an existing name (any case) replaces its filters and keeps its id", () => {
    const first = saveScreen([], " Momentum ", { minChangePct: 1 }, "s1", at);
    if (!first.ok) throw new Error();
    expect(first.screens).toEqual([{ id: "s1", name: "Momentum", filters: { minChangePct: 1 }, createdAt: at }]);
    const again = saveScreen(first.screens, "momentum", { minChangePct: 2 }, "s2", at);
    if (!again.ok) throw new Error();
    expect(again.screens).toEqual([{ id: "s1", name: "Momentum", filters: { minChangePct: 2 }, createdAt: at }]);
  });
  test("delete", () => {
    const s: SavedScreen[] = [{ id: "a", name: "A", filters: {}, createdAt: at }];
    expect(deleteScreen(s, "a")).toEqual([]);
    expect(deleteScreen(s, "zz")).toEqual(s);
  });
});
