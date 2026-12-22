import { describe, expect, test } from "bun:test";
import { ema, rsi, sma, vwap } from "./indicators";

const closes = [44.34, 44.09, 44.15, 43.61, 44.33, 44.83, 45.1, 45.42, 45.84, 46.08, 45.89, 46.03, 45.61, 46.28, 46.28];
const round = (xs: (number | null)[]) => xs.map((x) => (x === null ? null : Math.round(x * 1e9) / 1e9));

describe("sma", () => {
  test("averages the trailing window, null until full", () => {
    expect(sma([1, 2, 3, 4, 5], 3)).toEqual([null, null, 2, 3, 4]);
  });
  test("too little data", () => {
    expect(sma([1, 2], 3)).toEqual([null, null]);
    expect(sma([], 3)).toEqual([]);
  });
  test("rejects a bad period", () => {
    expect(() => sma([1, 2, 3], 0)).toThrow(RangeError);
    expect(() => sma([1, 2, 3], 1.5)).toThrow(RangeError);
    expect(() => ema([1], -1)).toThrow(RangeError);
    expect(() => rsi([1], 0)).toThrow(RangeError);
  });
});

describe("ema", () => {
  test("seeds with the SMA, then smooths with k = 2/(n+1)", () => {
    expect(round(ema([1, 2, 3, 4, 5], 3))).toEqual([null, null, 2, 3, 4]);
    expect(ema([2, 4, 6, 8, 12], 3)[4]).toBeCloseTo(9, 9);
  });
});

describe("rsi", () => {
  test("textbook value with Wilder smoothing", () => {
    const r = rsi(closes, 14);
    expect(r.slice(0, 14).every((x) => x === null)).toBe(true);
    expect(r[14]).toBeCloseTo(70.46, 1);
  });
  test("no losses gives 100, a flat series gives 50", () => {
    expect(rsi(Array.from({ length: 16 }, (_, i) => i + 1), 14)[14]).toBe(100);
    expect(rsi(Array(16).fill(10), 14)[15]).toBe(50);
  });
});

describe("vwap", () => {
  test("cumulative typical price weighted by volume", () => {
    expect(vwap([{ high: 12, low: 8, close: 10, volume: 100 }, { high: 22, low: 18, close: 20, volume: 300 }])).toEqual([10, 17.5]);
  });
  test("null while no volume has traded", () => {
    expect(vwap([{ high: 1, low: 1, close: 1, volume: 0 }])).toEqual([null]);
  });
});
