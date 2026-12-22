import { test, expect } from "bun:test";
import { createQuoteStore } from "./quote-store";
import type { Quote } from "@/domain/types";

const T = "2026-12-22T05:00:00.000Z";
const q = (id: string, price: number): Quote => ({ instrumentId: id, price, prevClose: 100, currency: "INR", source: "s", feedMode: "demo", exchangeTimestamp: T, receivedAt: T });

test("set notifies only that instrument's listeners, and get returns the latest", () => {
  const s = createQuoteStore();
  let tcs = 0;
  let infy = 0;
  s.subscribe("NSE:TCS", () => tcs++);
  s.subscribe("NSE:INFY", () => infy++);
  s.set(q("NSE:TCS", 101));
  s.set(q("NSE:TCS", 102));
  expect(tcs).toBe(2);
  expect(infy).toBe(0);
  expect(s.get("NSE:TCS")?.price).toBe(102);
  expect(s.get("NSE:INFY")).toBeUndefined();
});

test("unsubscribe stops notifications", () => {
  const s = createQuoteStore();
  let n = 0;
  const off = s.subscribe("NSE:TCS", () => n++);
  off();
  s.set(q("NSE:TCS", 101));
  expect(n).toBe(0);
});

test("all-quotes snapshot keeps its identity until something changes", () => {
  const s = createQuoteStore();
  let n = 0;
  s.subscribeAll(() => n++);
  const empty = s.getAll();
  expect(s.getAll()).toBe(empty);
  s.set(q("NSE:TCS", 101));
  const one = s.getAll();
  expect(one).not.toBe(empty);
  expect(one["NSE:TCS"].price).toBe(101);
  expect(s.getAll()).toBe(one);
  expect(n).toBe(1);
});

test("setMany notifies each instrument once and clear empties and notifies", () => {
  const s = createQuoteStore();
  const seen: string[] = [];
  s.subscribe("NSE:TCS", () => seen.push("tcs"));
  s.subscribe("NSE:INFY", () => seen.push("infy"));
  s.setMany([q("NSE:TCS", 1), q("NSE:INFY", 2)]);
  expect(seen.sort()).toEqual(["infy", "tcs"]);
  seen.length = 0;
  s.clear();
  expect(seen.sort()).toEqual(["infy", "tcs"]);
  expect(s.getAll()).toEqual({});
  expect(s.get("NSE:TCS")).toBeUndefined();
});
