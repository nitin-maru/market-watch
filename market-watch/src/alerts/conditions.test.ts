import { expect, test } from "bun:test";
import type { Candle, Quote } from "@/domain/types";
import { rsi } from "@/research/indicators";
import { buildDayContext, conditionsEqual, describeCondition, EMPTY_CONTEXT, measure, type Condition } from "./conditions";

const TODAY = "2026-12-24";
const day = (i: number) => new Date(Date.UTC(2026, 9, 1 + i)).toISOString().slice(0, 10);
const candles: Candle[] = Array.from({ length: 60 }, (_, i) => {
  const close = 100_00 + i * 10;
  return { date: day(i), open: close, high: close + 50, low: close - 50, close, volume: 1000 };
});
const history = [...candles, { date: TODAY, open: 1, high: 999_999, low: 1, close: 5, volume: 1 }];
const ctx = buildDayContext(history, TODAY);
const q = (o: Partial<Quote> = {}): Quote => ({
  instrumentId: "NSE:TCS", price: 10_300, prevClose: 10_000, currency: "INR", source: "demo", feedMode: "demo",
  exchangeTimestamp: "2026-12-24T05:00:00.000Z", receivedAt: "2026-12-24T05:00:00.000Z", ...o,
});

test("buildDayContext ignores today's candle and reads yesterday's high/low", () => {
  expect(ctx.prevHigh).toBe(candles[59].high);
  expect(ctx.prevLow).toBe(candles[59].low);
  expect(ctx.closes.length).toBe(60);
  expect(ctx.high52).toBe(candles[59].high);
  expect(ctx.low52).toBe(candles[0].low);
  expect(ctx.avgVolume20).toBe(1000);
  expect(ctx.date).toBe(TODAY);
});

test("sma only for periods with enough candles", () => {
  expect(ctx.sma[20]).toBeDefined();
  expect(ctx.sma[50]).toBeDefined();
  expect(ctx.sma[200]).toBeUndefined();
});

test("measure price", () => {
  expect(measure({ type: "price", direction: "above", threshold: 10_500 }, q(), ctx)).toEqual({ value: 10_300, level: 10_500 });
});

test("measure percentChange", () => {
  const c: Condition = { type: "percentChange", direction: "above", pct: 2 };
  expect(measure(c, q(), ctx)).toEqual({ value: 3, level: 2 });
  expect(measure(c, q({ prevClose: 0 }), ctx)).toBeNull();
});

test("measure volumeSpike", () => {
  const c: Condition = { type: "volumeSpike", multiple: 2 };
  expect(measure(c, q({ volume: 2500 }), ctx)).toEqual({ value: 2.5, level: 2 });
  expect(measure(c, q(), ctx)).toBeNull();
});

test("measure maCross 200 is null with 60 candles", () => {
  expect(measure({ type: "maCross", direction: "above", period: 200 }, q(), ctx)).toBeNull();
  expect(measure({ type: "maCross", direction: "above", period: 50 }, q(), ctx)).toEqual({ value: 10_300, level: ctx.sma[50]! });
});

test("measure prevDayBreak and week52Break use the context levels", () => {
  expect(measure({ type: "prevDayBreak", direction: "below" }, q(), ctx)).toEqual({ value: 10_300, level: ctx.prevLow! });
  expect(measure({ type: "week52Break", direction: "above" }, q(), ctx)).toEqual({ value: 10_300, level: ctx.high52! });
});

test("measure rsiLevel uses closes plus the live price", () => {
  const m = measure({ type: "rsiLevel", direction: "above", level: 70 }, q(), ctx)!;
  const expected = rsi([...ctx.closes, 10_300]).at(-1)!;
  expect(m.value).toBe(expected);
  expect(m.value).toBeGreaterThanOrEqual(0);
  expect(m.value).toBeLessThanOrEqual(100);
  const short = buildDayContext(candles.slice(0, 10), TODAY);
  expect(measure({ type: "rsiLevel", direction: "above", level: 70 }, q(), short)).toBeNull();
});

test("measure with EMPTY_CONTEXT is null for every non-price, non-percent type", () => {
  const cs: Condition[] = [
    { type: "prevDayBreak", direction: "above" },
    { type: "week52Break", direction: "below" },
    { type: "maCross", direction: "above", period: 20 },
    { type: "rsiLevel", direction: "below", level: 30 },
    { type: "volumeSpike", multiple: 2 },
  ];
  for (const c of cs) expect(measure(c, q({ volume: 5000 }), EMPTY_CONTEXT)).toBeNull();
});

test("describeCondition copy", () => {
  expect(describeCondition({ type: "price", direction: "above", threshold: 150_000 })).toBe("goes at or above ₹1,500.00");
  expect(describeCondition({ type: "price", direction: "below", threshold: 150_000 })).toBe("goes at or below ₹1,500.00");
  expect(describeCondition({ type: "percentChange", direction: "above", pct: 2 })).toBe("rises 2% or more from previous close");
  expect(describeCondition({ type: "percentChange", direction: "below", pct: -2.5 })).toBe("falls 2.5% or more from previous close");
  expect(describeCondition({ type: "prevDayBreak", direction: "above" })).toBe("breaks above yesterday's high");
  expect(describeCondition({ type: "prevDayBreak", direction: "below" })).toBe("breaks below yesterday's low");
  expect(describeCondition({ type: "week52Break", direction: "above" })).toBe("breaks above its 52-week high");
  expect(describeCondition({ type: "week52Break", direction: "below" })).toBe("breaks below its 52-week low");
  expect(describeCondition({ type: "maCross", direction: "above", period: 50 })).toBe("crosses above its 50-day average");
  expect(describeCondition({ type: "maCross", direction: "below", period: 50 })).toBe("crosses below its 50-day average");
  expect(describeCondition({ type: "rsiLevel", direction: "above", level: 70 })).toBe("RSI(14) rises to 70 or above");
  expect(describeCondition({ type: "rsiLevel", direction: "below", level: 30 })).toBe("RSI(14) falls to 30 or below");
  expect(describeCondition({ type: "volumeSpike", multiple: 2 })).toBe("volume reaches 2× its 20-day average");
});

test("conditionsEqual", () => {
  const a: Condition = { type: "price", direction: "above", threshold: 100 };
  expect(conditionsEqual(a, { type: "price", direction: "above", threshold: 100 })).toBe(true);
  expect(conditionsEqual(a, { type: "price", direction: "above", threshold: 101 })).toBe(false);
  expect(conditionsEqual(a, { type: "percentChange", direction: "above", pct: 100 })).toBe(false);
});
