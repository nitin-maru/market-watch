import { test, expect } from "bun:test";
import { processTick } from "./process-tick";
import { EMPTY_CONTEXT } from "@/alerts/conditions";
import type { AlertRule, Quote } from "@/domain/types";

const T = "2026-12-22T05:00:00.000Z";
const now = new Date(T);
const ctx = () => EMPTY_CONTEXT;
const q = (instrumentId: string, price: number): Quote => ({ instrumentId, price, prevClose: 100, currency: "INR", source: "s", feedMode: "demo", exchangeTimestamp: T, receivedAt: T });
const base = { enabled: true, bookmarked: false, createdAt: T };
const tcs: AlertRule = { ...base, id: "a", instrumentId: "NSE:TCS", kind: "target", condition: { type: "price", direction: "above", threshold: 100 }, lastObserved: { diff: -10, at: T } };
const infy: AlertRule = { ...base, id: "b", instrumentId: "NSE:INFY", kind: "reminder", condition: { type: "price", direction: "below", threshold: 50 }, lastObserved: { diff: 10, at: T } };

test("only rules for the quote's instrument change", () => {
  const out = processTick([tcs, infy], q("NSE:TCS", 95), now, ctx);
  expect(out.changed.map((r) => r.id)).toEqual(["a"]);
  expect(out.rules[1]).toBe(infy);
  expect(out.events).toEqual([]);
});

test("returns events for fired rules and the updated rules in changed", () => {
  const out = processTick([tcs, infy], q("NSE:TCS", 105), now, ctx);
  expect(out.events.map((e) => e.ruleId)).toEqual(["a"]);
  expect(out.changed[0].firedAt).toBe(T);
  expect(out.rules[0]).toBe(out.changed[0]);
});

test("no change returns empty changed and the same array", () => {
  const rules = [infy];
  const out = processTick(rules, q("NSE:TCS", 105), now, ctx);
  expect(out.changed).toEqual([]);
  expect(out.rules).toBe(rules);
});

test("processTick passes ctxFor(q.instrumentId)", () => {
  const seen: string[] = [];
  processTick([tcs, infy], q("NSE:TCS", 95), now, (id) => (seen.push(id), EMPTY_CONTEXT));
  expect(seen).toEqual(["NSE:TCS"]);
});
