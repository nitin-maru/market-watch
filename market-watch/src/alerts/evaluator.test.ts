import { test, expect } from "bun:test";
import { evaluateRule, isExpired, rearmsAt } from "./evaluator";
import { setRuleEnabled, rearmRule } from "./rules";
import { EMPTY_CONTEXT, type Condition, type DayContext } from "./conditions";
import type { AlertEvent, AlertRule, Quote } from "@/domain/types";

const T0 = Date.parse("2026-12-22T05:00:00.000Z");
const MIN = 60_000;
const quote = (price: number, ms = 0, o: Partial<Quote> = {}): Quote => {
  const ts = new Date(T0 + ms).toISOString();
  return { instrumentId: "NSE:TCS", price, prevClose: 10000, currency: "INR", source: "s", feedMode: "demo", exchangeTimestamp: ts, receivedAt: ts, ...o };
};
const nowAt = (ms = 0) => new Date(T0 + ms);
const make = (condition: Condition, o: Partial<AlertRule> = {}): AlertRule => ({
  id: "r1", instrumentId: "NSE:TCS", kind: "target", condition, enabled: true, bookmarked: false, createdAt: new Date(T0).toISOString(), ...o,
});
const rule = (direction: "above" | "below", threshold = 10000, kind: AlertRule["kind"] = "target") =>
  make({ type: "price", direction, threshold }, { kind });

function feed(r: AlertRule, prices: number[], ctx: DayContext = EMPTY_CONTEXT, start = 0, o: (i: number) => Partial<Quote> = () => ({})) {
  const events: AlertEvent[] = [];
  prices.forEach((p, i) => {
    const ms = start + i * 1000;
    const out = evaluateRule(r, quote(p, ms, o(i)), nowAt(ms), ctx);
    r = out.rule;
    if (out.event) events.push(out.event);
  });
  return { rule: r, events };
}

test("fires once on upward cross", () => {
  const { rule: r, events } = feed(rule("above"), [9900, 10000, 10100, 9900, 10200]);
  expect(events.length).toBe(1);
  expect(events[0]).toMatchObject({ ruleId: "r1", instrumentId: "NSE:TCS", kind: "target", condition: { type: "price", direction: "above", threshold: 10000 }, value: 10000, level: 10000, price: 10000 });
  expect(r.firedAt).toBe(nowAt(1000).toISOString());
});

test("fires on downward cross for stop loss", () => {
  const { events } = feed(rule("below", 9500, "stopLoss"), [9600, 9550, 9400]);
  expect(events.map((e) => e.price)).toEqual([9400]);
});

test("first observation only sets baseline even if already past", () => {
  const { rule: r, events } = feed(rule("above"), [10500]);
  expect(events).toEqual([]);
  expect(r.lastObserved?.diff).toBe(500);
});

test("ignores quotes for other instruments", () => {
  const r = rule("above");
  expect(evaluateRule(r, { ...quote(9000), instrumentId: "NSE:INFY" }, nowAt(), EMPTY_CONTEXT).rule).toBe(r);
});

test("stale quote neither fires nor updates lastObserved", () => {
  const r = evaluateRule(rule("above"), quote(9900), nowAt(), EMPTY_CONTEXT).rule;
  const out = evaluateRule(r, quote(10100, 0), nowAt(20_000), EMPTY_CONTEXT);
  expect(out.event).toBeUndefined();
  expect(out.rule.lastObserved?.diff).toBe(-100);
});

test("paused rule ignores quotes; resume does not fire for a cross while paused", () => {
  let r = evaluateRule(rule("above"), quote(9900), nowAt(), EMPTY_CONTEXT).rule;
  r = setRuleEnabled(r, false);
  r = evaluateRule(r, quote(10100, 1000), nowAt(1000), EMPTY_CONTEXT).rule;
  expect(r.firedAt).toBeUndefined();
  r = setRuleEnabled(r, true);
  const out = evaluateRule(r, quote(10200, 2000), nowAt(2000), EMPTY_CONTEXT);
  expect(out.event).toBeUndefined();
  expect(out.rule.lastObserved?.diff).toBe(200);
});

test("rearmRule allows firing again on a later cross", () => {
  let { rule: r } = feed(rule("above"), [9900, 10100]);
  r = rearmRule(r);
  const { events } = feed(r, [9800, 10050]);
  expect(events.length).toBe(1);
});

test("percentChange fires when change crosses 2%", () => {
  const { events } = feed(make({ type: "percentChange", direction: "above", pct: 2 }), [10150, 10210]);
  expect(events.length).toBe(1);
  expect(events[0].value).toBeCloseTo(2.1, 6);
  expect(events[0].level).toBe(2);
  expect(events[0].price).toBe(10210);
});

test("maCross uses the context level", () => {
  const ctx: DayContext = { ...EMPTY_CONTEXT, date: "2026-12-22", sma: { 50: 10000 } };
  const { events } = feed(make({ type: "maCross", direction: "above", period: 50 }), [9990, 10005], ctx);
  expect(events.map((e) => e.level)).toEqual([10000]);
});

test("missing data never fires and drops the baseline", () => {
  const ctx: DayContext = { ...EMPTY_CONTEXT, date: "2026-12-22", avgVolume20: 1000 };
  let r = make({ type: "volumeSpike", multiple: 2 }, { lastObserved: { diff: -1, at: "x" } });
  let out = evaluateRule(r, quote(10000), nowAt(), ctx); // no volume
  expect(out.event).toBeUndefined();
  expect(out.rule.lastObserved).toBeUndefined();
  r = out.rule;
  out = evaluateRule(r, quote(10000, 1000, { volume: 3000 }), nowAt(1000), ctx);
  expect(out.event).toBeUndefined();
  expect(out.rule.lastObserved?.diff).toBe(1);
});

test("a rule with no baseline and missing data is returned unchanged", () => {
  const r = make({ type: "prevDayBreak", direction: "above" });
  expect(evaluateRule(r, quote(10000), nowAt(), EMPTY_CONTEXT).rule).toBe(r);
});

test("expired rule is skipped", () => {
  const r = { ...rule("above"), validUntil: "2026-12-23", lastObserved: { diff: -100, at: "x" } };
  const at = Date.parse("2026-12-24T05:00:00.000Z") - T0;
  const out = evaluateRule(r, quote(10100, at), nowAt(at), EMPTY_CONTEXT);
  expect(out.event).toBeUndefined();
  expect(out.rule).toBe(r);
  expect(isExpired(r, nowAt(at))).toBe(true);
});

test("validUntil today still fires", () => {
  const r = { ...rule("above"), validUntil: "2026-12-22" };
  expect(feed(r, [9900, 10100]).events.length).toBe(1);
  expect(isExpired(r, nowAt())).toBe(false);
});

test("cooldown re-arm needs a fresh crossing", () => {
  const fired = { ...rule("above"), repeat: { cooldownMinutes: 5 as const }, firedAt: nowAt().toISOString(), lastObserved: { diff: 100, at: "x" } };
  expect(rearmsAt(fired)?.toISOString()).toBe(nowAt(5 * MIN).toISOString());
  // inside the cooldown: nothing, even on a crossing
  let out = evaluateRule({ ...fired, lastObserved: { diff: -100, at: "x" } }, quote(10100, 4 * MIN), nowAt(4 * MIN), EMPTY_CONTEXT);
  expect(out.event).toBeUndefined();
  expect(out.rule.firedAt).toBe(fired.firedAt);
  // after the cooldown, still above: re-armed with a fresh baseline, no event
  out = evaluateRule(fired, quote(10100, 6 * MIN), nowAt(6 * MIN), EMPTY_CONTEXT);
  expect(out.event).toBeUndefined();
  expect(out.rule.firedAt).toBeUndefined();
  expect(out.rule.lastObserved?.diff).toBe(100);
  // a dip and a rise fire again
  const again = feed(out.rule, [9900, 10100], EMPTY_CONTEXT, 6 * MIN + 1000);
  expect(again.events.length).toBe(1);
});

test("fired rule without repeat stays fired", () => {
  const fired = { ...rule("above"), firedAt: nowAt().toISOString() };
  expect(rearmsAt(fired)).toBeUndefined();
  expect(evaluateRule(fired, quote(9900, 3_600_000), nowAt(3_600_000), EMPTY_CONTEXT).rule).toBe(fired);
});
