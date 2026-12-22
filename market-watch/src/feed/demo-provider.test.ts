import { test, expect } from "bun:test";
import { createDemoProvider } from "./demo-provider";
import { DEMO_BASE_PRICES } from "@/data/catalog";
import type { Quote } from "@/domain/types";

function fakeTimers() {
  const cbs = new Map<number, () => void>();
  let next = 1;
  return {
    setInterval: ((cb: () => void) => { const id = next++; cbs.set(id, cb); return id; }) as unknown as typeof setInterval,
    clearInterval: ((id: number) => { cbs.delete(id); }) as unknown as typeof clearInterval,
    tick: () => [...cbs.values()].forEach((cb) => cb()),
    active: () => cbs.size,
  };
}

function seeded(seed = 42) {
  let s = seed;
  return () => ((s = (s * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
}

const NOW = new Date("2026-12-22T05:00:00.000Z");
const make = (t: ReturnType<typeof fakeTimers>) =>
  createDemoProvider({ random: seeded(), now: () => NOW, setInterval: t.setInterval, clearInterval: t.clearInterval });

test("emits an initial demo quote per id on subscribe", () => {
  const t = fakeTimers();
  const got: Quote[] = [];
  make(t).subscribe(["NSE:TCS", "NSE:INFY"], (q) => got.push(q));
  expect(got.map((q) => q.instrumentId).sort()).toEqual(["NSE:INFY", "NSE:TCS"]);
  const tcs = got.find((q) => q.instrumentId === "NSE:TCS")!;
  expect(tcs.price).toBe(DEMO_BASE_PRICES["NSE:TCS"]);
  expect(tcs.prevClose).toBe(DEMO_BASE_PRICES["NSE:TCS"]);
  expect(tcs.feedMode).toBe("demo");
  expect(tcs.source).toBe("Simulated demo feed");
  expect(tcs.currency).toBe("INR");
  expect(tcs.receivedAt).toBe(NOW.toISOString());
});

test("each tick moves at most ±0.3% and stays an integer", () => {
  const t = fakeTimers();
  let last = DEMO_BASE_PRICES["NSE:TCS"];
  let count = 0;
  make(t).subscribe(["NSE:TCS"], (q) => {
    expect(Number.isInteger(q.price)).toBe(true);
    expect(Math.abs(q.price - last)).toBeLessThanOrEqual(Math.ceil(last * 0.003));
    last = q.price;
    count++;
  });
  for (let i = 0; i < 50; i++) t.tick();
  expect(count).toBe(51);
});

test("unsubscribe stops ticks", () => {
  const t = fakeTimers();
  let n = 0;
  const unsub = make(t).subscribe(["NSE:TCS"], () => n++);
  unsub();
  t.tick();
  expect(n).toBe(1);
  expect(t.active()).toBe(0);
});

test("pause stops ticks and resume restarts them", () => {
  const t = fakeTimers();
  let n = 0;
  const p = make(t);
  p.subscribe(["NSE:TCS"], () => n++);
  p.pause();
  t.tick();
  expect(n).toBe(1);
  p.resume();
  t.tick();
  expect(n).toBe(2);
});

test("market status is labelled as demo", () => {
  expect(make(fakeTimers()).marketStatus(NOW)).toEqual({ state: "open", label: "Demo market (always open)" });
});

test("quotes carry open, day range, volume and 52-week range", () => {
  const t = fakeTimers();
  const got: Quote[] = [];
  const p = make(t);
  p.subscribe(["NSE:TCS"], (q) => got.push(q));
  for (let i = 0; i < 40; i++) t.tick();
  const base = DEMO_BASE_PRICES["NSE:TCS"];
  const candles = p.dailyHistory!("NSE:TCS");
  let prevVol = 0;
  for (const q of got) {
    expect(q.open).toBe(base);
    expect(q.dayHigh!).toBeGreaterThanOrEqual(Math.max(q.price, q.open!));
    expect(q.dayLow!).toBeLessThanOrEqual(Math.min(q.price, q.open!));
    expect(Number.isInteger(q.volume)).toBe(true);
    expect(q.volume!).toBeGreaterThanOrEqual(prevVol);
    prevVol = q.volume!;
    expect(q.high52w!).toBe(Math.max(q.dayHigh!, ...candles.map((c) => c.high)));
    expect(q.low52w!).toBe(Math.min(q.dayLow!, ...candles.map((c) => c.low)));
  }
  const last = got.at(-1)!;
  expect(last.dayHigh).toBe(Math.max(base, ...got.map((q) => q.price)));
  expect(last.dayLow).toBe(Math.min(base, ...got.map((q) => q.price)));
  expect(last.volume!).toBeGreaterThan(0);
});

test("dailyHistory gives a stable year of candles ending at the previous close", () => {
  const a = make(fakeTimers()).dailyHistory!("NSE:TCS");
  const b = make(fakeTimers()).dailyHistory!("NSE:TCS");
  expect(a.length).toBe(250);
  expect(a.at(-1)!.close).toBe(DEMO_BASE_PRICES["NSE:TCS"]);
  expect(b).toEqual(a);
  expect(make(fakeTimers()).dailyHistory!("NSE:NOPE")).toEqual([]);
});

test("intraday records every emitted price in order, capped at 400 points", () => {
  const t = fakeTimers();
  const p = make(t);
  const prices: number[] = [];
  p.subscribe(["NSE:TCS"], (q) => prices.push(q.price));
  for (let i = 0; i < 5; i++) t.tick();
  expect(p.intraday!("NSE:TCS").map((x) => x.price)).toEqual(prices);
  for (let i = 0; i < 500; i++) t.tick();
  const pts = p.intraday!("NSE:TCS");
  expect(pts.length).toBe(400);
  expect(pts.at(-1)!.price).toBe(prices.at(-1)!);
  expect(p.intraday!("NSE:INFY")).toEqual([]);
});

test("a second subscriber to the same id does not add a duplicate point", () => {
  const t = fakeTimers();
  const p = make(t);
  p.subscribe(["NSE:TCS"], () => {});
  p.subscribe(["NSE:TCS"], () => {});
  t.tick();
  expect(p.intraday!("NSE:TCS").length).toBe(2);
});
