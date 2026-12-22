import { test, expect } from "bun:test";
import { evaluateRule } from "./evaluator";
import { createRule, setRuleEnabled, rearmRule } from "./rules";
import type { AlertEvent, AlertRule, Quote } from "@/domain/types";

const T0 = Date.parse("2026-12-22T05:00:00.000Z");
const quote = (price: number, ms = 0): Quote => {
  const ts = new Date(T0 + ms).toISOString();
  return { instrumentId: "NSE:TCS", price, prevClose: 10000, currency: "INR", source: "s", feedMode: "demo", exchangeTimestamp: ts, receivedAt: ts };
};
const nowAt = (ms = 0) => new Date(T0 + ms);
const rule = (direction: "above" | "below", threshold = 10000, kind: AlertRule["kind"] = "target") =>
  createRule({ instrumentId: "NSE:TCS", kind, direction, threshold }, new Date(T0).toISOString(), "r1");

function feed(r: AlertRule, prices: number[]) {
  const events: AlertEvent[] = [];
  prices.forEach((p, i) => {
    const out = evaluateRule(r, quote(p, i * 1000), nowAt(i * 1000));
    r = out.rule;
    if (out.event) events.push(out.event);
  });
  return { rule: r, events };
}

test("fires once on upward cross", () => {
  const { rule: r, events } = feed(rule("above"), [9900, 10000, 10100, 9900, 10200]);
  expect(events.length).toBe(1);
  expect(events[0]).toMatchObject({ ruleId: "r1", instrumentId: "NSE:TCS", kind: "target", direction: "above", threshold: 10000, price: 10000 });
  expect(r.firedAt).toBe(nowAt(1000).toISOString());
});

test("fires on downward cross for stop loss", () => {
  const { events } = feed(rule("below", 9500, "stopLoss"), [9600, 9550, 9400]);
  expect(events.map((e) => e.price)).toEqual([9400]);
});

test("first observation only sets baseline even if already past", () => {
  const { rule: r, events } = feed(rule("above"), [10500]);
  expect(events).toEqual([]);
  expect(r.lastObserved?.price).toBe(10500);
});

test("ignores quotes for other instruments", () => {
  const r = rule("above");
  expect(evaluateRule(r, { ...quote(9000), instrumentId: "NSE:INFY" }, nowAt()).rule).toBe(r);
});

test("stale quote neither fires nor updates lastObserved", () => {
  const r = evaluateRule(rule("above"), quote(9900), nowAt()).rule;
  const out = evaluateRule(r, quote(10100, 0), nowAt(20_000));
  expect(out.event).toBeUndefined();
  expect(out.rule.lastObserved?.price).toBe(9900);
});

test("paused rule ignores quotes; resume does not fire for a cross while paused", () => {
  let r = evaluateRule(rule("above"), quote(9900), nowAt()).rule;
  r = setRuleEnabled(r, false);
  r = evaluateRule(r, quote(10100, 1000), nowAt(1000)).rule;
  expect(r.firedAt).toBeUndefined();
  r = setRuleEnabled(r, true);
  const out = evaluateRule(r, quote(10200, 2000), nowAt(2000));
  expect(out.event).toBeUndefined();
  expect(out.rule.lastObserved?.price).toBe(10200);
});

test("rearmRule allows firing again on a later cross", () => {
  let { rule: r } = feed(rule("above"), [9900, 10100]);
  r = rearmRule(r);
  const { events } = feed(r, [9800, 10050]);
  expect(events.length).toBe(1);
});
