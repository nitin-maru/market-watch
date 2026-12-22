import { test, expect } from "bun:test";
import { demoDailyCandles, seededRandom } from "./demo-history";

const END = new Date("2026-12-22T05:00:00.000Z"); // a Tuesday

test("seededRandom is deterministic per seed and stays in [0, 1)", () => {
  const a = seededRandom("NSE:TCS");
  const b = seededRandom("NSE:TCS");
  const c = seededRandom("NSE:INFY");
  const xs = Array.from({ length: 100 }, a);
  expect(Array.from({ length: 100 }, b)).toEqual(xs);
  expect(Array.from({ length: 100 }, c)).not.toEqual(xs);
  for (const x of xs) expect(x >= 0 && x < 1).toBe(true);
});

test("demoDailyCandles is deterministic and ends at the given close", () => {
  const a = demoDailyCandles("NSE:TCS", 412350, 250, END);
  expect(demoDailyCandles("NSE:TCS", 412350, 250, END)).toEqual(a);
  expect(a.length).toBe(250);
  expect(a.at(-1)!.close).toBe(412350);
});

test("candles are weekdays in ascending order, ending before the end date", () => {
  const c = demoDailyCandles("NSE:TCS", 412350, 30, END);
  expect(c.at(-1)!.date).toBe("2026-12-21");
  for (let i = 0; i < c.length; i++) {
    const day = new Date(`${c[i].date}T00:00:00Z`).getUTCDay();
    expect(day === 0 || day === 6).toBe(false);
    if (i > 0) expect(c[i].date > c[i - 1].date).toBe(true);
  }
});

test("every candle is valid integer OHLCV", () => {
  for (const k of demoDailyCandles("NSE:INFY", 158010, 250, END)) {
    for (const v of [k.open, k.high, k.low, k.close, k.volume]) expect(Number.isInteger(v)).toBe(true);
    expect(k.high).toBeGreaterThanOrEqual(Math.max(k.open, k.close));
    expect(k.low).toBeLessThanOrEqual(Math.min(k.open, k.close));
    expect(k.low).toBeGreaterThanOrEqual(5);
    expect(k.volume).toBeGreaterThan(0);
  }
});

test("each candle opens near the previous close", () => {
  const c = demoDailyCandles("NSE:INFY", 158010, 100, END);
  for (let i = 1; i < c.length; i++) {
    expect(Math.abs(c[i].open - c[i - 1].close)).toBeLessThanOrEqual(Math.ceil(c[i - 1].close * 0.01));
  }
});
