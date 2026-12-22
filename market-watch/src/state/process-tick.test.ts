import { test, expect } from "bun:test";
import { processTick } from "./process-tick";
import { createRule } from "@/alerts/rules";
import type { Quote } from "@/domain/types";

const T = "2026-12-22T05:00:00.000Z";
const now = new Date(T);
const q = (instrumentId: string, price: number): Quote => ({ instrumentId, price, prevClose: 100, currency: "INR", source: "s", feedMode: "demo", exchangeTimestamp: T, receivedAt: T });
const tcs = { ...createRule({ instrumentId: "NSE:TCS", kind: "target", direction: "above", threshold: 100 }, T, "a"), lastObserved: { price: 90, at: T } };
const infy = { ...createRule({ instrumentId: "NSE:INFY", kind: "reminder", direction: "below", threshold: 50 }, T, "b"), lastObserved: { price: 60, at: T } };

test("only rules for the quote's instrument change", () => {
  const out = processTick([tcs, infy], q("NSE:TCS", 95), now);
  expect(out.changed.map((r) => r.id)).toEqual(["a"]);
  expect(out.rules[1]).toBe(infy);
  expect(out.events).toEqual([]);
});

test("returns events for fired rules and the updated rules in changed", () => {
  const out = processTick([tcs, infy], q("NSE:TCS", 105), now);
  expect(out.events.map((e) => e.ruleId)).toEqual(["a"]);
  expect(out.changed[0].firedAt).toBe(T);
  expect(out.rules[0]).toBe(out.changed[0]);
});

test("no change returns empty changed and the same array", () => {
  const rules = [infy];
  const out = processTick(rules, q("NSE:TCS", 105), now);
  expect(out.changed).toEqual([]);
  expect(out.rules).toBe(rules);
});
