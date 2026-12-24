import { expect, test } from "bun:test";
import type { Candle } from "@/domain/types";
import { averageSeries, candleColors, candleSeries, intradaySeries, isNewer, RANGE_DAYS, todayCandle } from "./chart-data";
import { quote } from "./fixtures.test-util";

const day = (i: number) => new Date(Date.UTC(2025, 0, 1) + i * 86_400_000).toISOString().slice(0, 10);
const history = (n: number): Candle[] =>
  Array.from({ length: n }, (_, i) => ({ date: day(i), open: 100 + i, high: 101 + i, low: 99 + i, close: 100 + i, volume: 10 }));
const today: Candle = { date: "2026-12-22", open: 1, high: 3, low: 1, close: 2, volume: 5 };

test("todayCandle builds an IST-dated candle from the quote, or null without the day's range", () => {
  const q = quote("TCS", 10200, { open: 10000, dayHigh: 10300, dayLow: 9900, volume: 42, exchangeTimestamp: "2026-12-21T20:00:00.000Z" });
  expect(todayCandle(q)).toEqual({ date: "2026-12-22", open: 10000, high: 10300, low: 9900, close: 10200, volume: 42 });
  expect(todayCandle(quote("TCS", 10200, { open: 10000, dayLow: 9900, volume: 1 }))).toBeNull();
});

test("candleSeries keeps the last N sessions, ending with today", () => {
  const s = candleSeries(history(300), today, "1M");
  expect(s.length).toBe(RANGE_DAYS["1M"]);
  expect(s.at(-1)).toEqual(today);
  expect(s.at(-2)?.date).toBe(day(299));
  expect(candleSeries(history(3), null, "1Y").length).toBe(3);
});

test("today replaces a history candle with the same date", () => {
  const h = history(10);
  const same = { ...today, date: h[9].date };
  const s = candleSeries(h, same, "1W");
  expect(s.length).toBe(5);
  expect(s.at(-1)).toEqual(same);
  expect(s.at(-2)?.date).toBe(h[8].date);
});

test("averageSeries uses the full history so the line starts at the left edge", () => {
  const s = averageSeries(history(60), null, "1M", 20);
  expect(s.length).toBe(21);
  expect(s[0].date).toBe(day(39));
  expect(s[0].value).toBe((100 + 20 + 100 + 39) / 2);
  expect(averageSeries(history(10), null, "1M", 20)).toEqual([]);
});

test("intradaySeries uses UTC seconds and keeps the last price per second", () => {
  const s = intradaySeries([
    { at: "2026-12-22T05:00:00.100Z", price: 1 },
    { at: "2026-12-22T05:00:00.900Z", price: 2 },
    { at: "2026-12-22T05:00:01.000Z", price: 3 },
  ]);
  const t = Date.parse("2026-12-22T05:00:00Z") / 1000;
  expect(s).toEqual([{ time: t, value: 2 }, { time: t + 1, value: 3 }]);
});

test("candle colours: up candles are hollow so direction shows by shape, not colour alone", () => {
  const c = candleColors("green", "red");
  expect(c.upColor).toBe("transparent");
  expect(c.borderUpColor).toBe("green");
  expect(c.wickUpColor).toBe("green");
  expect(c.downColor).toBe("red");
  expect(c.borderDownColor).toBe("red");
});

test("isNewer: chart updates only move forward (equal time replaces the last point)", () => {
  expect(isNewer(10, undefined)).toBe(true);
  expect(isNewer(10, 9)).toBe(true);
  expect(isNewer(10, 10)).toBe(true);
  expect(isNewer(9, 10)).toBe(false);
  expect(isNewer("2026-12-24", "2026-12-23")).toBe(true);
  expect(isNewer("2026-12-24", "2026-12-24")).toBe(true);
  expect(isNewer("2026-12-22", "2026-12-23")).toBe(false);
});
