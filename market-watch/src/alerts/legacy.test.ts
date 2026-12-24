import { test, expect } from "bun:test";
import { upgradeEvent, upgradeRule } from "./legacy";

const T = "2026-12-22T05:00:00.000Z";

test("upgradeRule maps a flat rule to a price condition, keeping its other fields", () => {
  const flat = { id: "r1", instrumentId: "NSE:TCS", kind: "target", direction: "above", threshold: 100, enabled: true, bookmarked: false, createdAt: T, firedAt: T };
  expect(upgradeRule(flat)).toEqual({ id: "r1", instrumentId: "NSE:TCS", kind: "target", condition: { type: "price", direction: "above", threshold: 100 }, enabled: true, bookmarked: false, createdAt: T, firedAt: T });
});

test("upgradeRule leaves new rules and non-objects alone", () => {
  const rule = { id: "r1", condition: { type: "volumeSpike", multiple: 2 } };
  expect(upgradeRule(rule)).toBe(rule);
  expect(upgradeRule(null)).toBeNull();
  expect(upgradeRule("x")).toBe("x");
});

test("upgradeEvent maps a flat event to condition, value and level", () => {
  const flat = { id: "e1", ruleId: "r1", instrumentId: "NSE:TCS", kind: "target", direction: "above", threshold: 100, price: 120, at: T };
  expect(upgradeEvent(flat)).toEqual({ id: "e1", ruleId: "r1", instrumentId: "NSE:TCS", kind: "target", condition: { type: "price", direction: "above", threshold: 100 }, value: 120, level: 100, price: 120, at: T });
  const fresh = { id: "e1", condition: { type: "price" } };
  expect(upgradeEvent(fresh)).toBe(fresh);
});
