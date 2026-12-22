import { test, expect } from "bun:test";
import { createRule, defaultDirection, setRuleEnabled, rearmRule, isAlreadyPast, alertTitle } from "./rules";

const T = "2026-12-22T05:00:00.000Z";

test("createRule sets defaults", () => {
  const r = createRule({ instrumentId: "NSE:TCS", kind: "target", direction: "above", threshold: 330000 }, T, "r1");
  expect(r).toEqual({ id: "r1", instrumentId: "NSE:TCS", kind: "target", direction: "above", threshold: 330000, enabled: true, bookmarked: false, createdAt: T });
  expect(createRule({ instrumentId: "x", kind: "reminder", direction: "below", threshold: 1 }, T).id).toBeString();
});

test("defaultDirection per kind", () => {
  expect(defaultDirection("target")).toBe("above");
  expect(defaultDirection("stopLoss")).toBe("below");
  expect(defaultDirection("reminder")).toBe("above");
});

test("setRuleEnabled and rearmRule clear the baseline", () => {
  const r = { ...createRule({ instrumentId: "x", kind: "target", direction: "above", threshold: 10 }, T, "r"), lastObserved: { price: 5, at: T }, firedAt: T };
  expect(setRuleEnabled(r, false)).toMatchObject({ enabled: false, lastObserved: undefined, firedAt: T });
  const a = rearmRule(r);
  expect(a.firedAt).toBeUndefined();
  expect(a.lastObserved).toBeUndefined();
});

test("isAlreadyPast in both directions, boundary counts", () => {
  expect(isAlreadyPast({ direction: "above", threshold: 100 }, 100)).toBe(true);
  expect(isAlreadyPast({ direction: "above", threshold: 100 }, 99)).toBe(false);
  expect(isAlreadyPast({ direction: "below", threshold: 100 }, 100)).toBe(true);
  expect(isAlreadyPast({ direction: "below", threshold: 100 }, 101)).toBe(false);
});

test("alertTitle uses the exact copy", () => {
  expect(alertTitle("target")).toBe("Your target or stop loss hit.");
  expect(alertTitle("stopLoss")).toBe("Your target or stop loss hit.");
  expect(alertTitle("reminder")).toBe("Your price reminder hit.");
});
