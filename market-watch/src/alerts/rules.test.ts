import { test, expect } from "bun:test";
import { applyRuleEdit, copyRule, createRule, defaultDirection, setRuleEnabled, rearmRule, isAlreadyPast, alertTitle, priceFromNow, rebasePrice } from "./rules";
import { EMPTY_CONTEXT, type Condition } from "./conditions";
import type { Quote } from "@/domain/types";

const T = "2026-12-22T05:00:00.000Z";
const price = (direction: "above" | "below", threshold: number): Condition => ({ type: "price", direction, threshold });
const q = (p: number): Quote => ({ instrumentId: "x", price: p, prevClose: p, currency: "INR", source: "s", feedMode: "demo", exchangeTimestamp: T, receivedAt: T });

test("createRule sets defaults", () => {
  const r = createRule({ instrumentId: "NSE:TCS", kind: "target", condition: price("above", 330000) }, T, "r1");
  expect(r).toEqual({ id: "r1", instrumentId: "NSE:TCS", kind: "target", condition: price("above", 330000), enabled: true, bookmarked: false, createdAt: T });
  expect(createRule({ instrumentId: "x", kind: "reminder", condition: price("below", 1) }, T).id).toBeString();
  const extra = createRule({ instrumentId: "x", kind: "reminder", condition: price("below", 1), validUntil: "2026-12-31", repeat: { cooldownMinutes: 15 } }, T, "r");
  expect(extra).toMatchObject({ validUntil: "2026-12-31", repeat: { cooldownMinutes: 15 } });
});

test("defaultDirection per kind", () => {
  expect(defaultDirection("target")).toBe("above");
  expect(defaultDirection("stopLoss")).toBe("below");
  expect(defaultDirection("reminder")).toBe("above");
});

test("setRuleEnabled and rearmRule clear the baseline", () => {
  const r = { ...createRule({ instrumentId: "x", kind: "target", condition: price("above", 10) }, T, "r"), lastObserved: { diff: 5, at: T }, firedAt: T };
  expect(setRuleEnabled(r, false)).toMatchObject({ enabled: false, lastObserved: undefined, firedAt: T });
  const a = rearmRule(r);
  expect(a.firedAt).toBeUndefined();
  expect(a.lastObserved).toBeUndefined();
});

test("isAlreadyPast in both directions, boundary counts; false without data", () => {
  expect(isAlreadyPast(price("above", 100), q(100), EMPTY_CONTEXT)).toBe(true);
  expect(isAlreadyPast(price("above", 100), q(99), EMPTY_CONTEXT)).toBe(false);
  expect(isAlreadyPast(price("below", 100), q(100), EMPTY_CONTEXT)).toBe(true);
  expect(isAlreadyPast(price("below", 100), q(101), EMPTY_CONTEXT)).toBe(false);
  expect(isAlreadyPast({ type: "maCross", direction: "above", period: 50 }, q(100), EMPTY_CONTEXT)).toBe(false);
});

test("alertTitle uses the exact copy", () => {
  expect(alertTitle("target")).toBe("Your target or stop loss hit.");
  expect(alertTitle("stopLoss")).toBe("Your target or stop loss hit.");
  expect(alertTitle("reminder")).toBe("Your price reminder hit.");
});

test("applyRuleEdit with an unchanged condition keeps the live firedAt (editor opened before fire)", () => {
  const stale = createRule({ instrumentId: "x", kind: "target", condition: price("above", 100) }, T, "r");
  const live = { ...stale, firedAt: "2026-12-22T05:01:00.000Z", bookmarked: true, lastObserved: { diff: 1, at: T } };
  const out = applyRuleEdit(live, { kind: "reminder", condition: price("above", 100), validUntil: "2026-12-31" });
  expect(out.firedAt).toBe(live.firedAt);
  expect(out.kind).toBe("reminder");
  expect(out.validUntil).toBe("2026-12-31");
  expect(out.bookmarked).toBe(true);
  expect(out.lastObserved).toBeUndefined();
});

test("applyRuleEdit with a new condition clears firedAt; cleared fields are removed", () => {
  const live = { ...createRule({ instrumentId: "x", kind: "target", condition: price("above", 100), repeat: { cooldownMinutes: 5 } }, T, "r"), firedAt: T };
  expect(applyRuleEdit(live, { kind: "target", condition: price("above", 120) }).firedAt).toBeUndefined();
  expect(applyRuleEdit(live, { kind: "target", condition: price("below", 100) }).firedAt).toBeUndefined();
  expect(applyRuleEdit(live, { kind: "target", condition: price("above", 100) }).repeat).toBeUndefined();
});

test("priceFromNow rounds to whole paise", () => {
  expect(priceFromNow(150000, 5)).toBe(157500);
  expect(priceFromNow(333, 5)).toBe(350);
  expect(priceFromNow(150000, -10)).toBe(135000);
});

test("rebasePrice keeps the same % distance", () => {
  expect(rebasePrice({ type: "price", direction: "above", threshold: 110000 }, 100000, 200000)).toEqual({ type: "price", direction: "above", threshold: 220000 });
  expect(rebasePrice({ type: "price", direction: "below", threshold: 333 }, 1000, 1000)).toEqual({ type: "price", direction: "below", threshold: 333 });
});

test("copyRule: new id and instrument, not fired, same condition and options", () => {
  const src = { ...createRule({ instrumentId: "NSE:TCS", kind: "stopLoss", condition: { type: "rsiLevel", direction: "below", level: 30 }, validUntil: "2026-12-31", repeat: { cooldownMinutes: 60 } }, T, "r"), bookmarked: true, firedAt: T, lastObserved: { diff: 1, at: T } };
  const c = copyRule(src, "NSE:INFY", "2026-12-23T05:00:00.000Z", "r2");
  expect(c).toEqual({ id: "r2", instrumentId: "NSE:INFY", kind: "stopLoss", condition: { type: "rsiLevel", direction: "below", level: 30 }, enabled: true, bookmarked: false, createdAt: "2026-12-23T05:00:00.000Z", validUntil: "2026-12-31", repeat: { cooldownMinutes: 60 } });
  expect(c.condition).not.toBe(src.condition);
});
