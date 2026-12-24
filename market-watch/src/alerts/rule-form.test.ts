import { test, expect } from "bun:test";
import { CONDITION_LABEL, formFromRule, readRuleForm, showErrorsAtOpen, type RuleForm } from "./rule-form";
import type { Condition } from "./conditions";
import type { AlertRule } from "@/domain/types";

const TODAY = "2026-12-24";
const T = "2026-12-24T05:00:00.000Z";
const rule = (condition: Condition, o: Partial<AlertRule> = {}): AlertRule => ({ id: "r", instrumentId: "NSE:TCS", kind: "target", condition, enabled: true, bookmarked: false, createdAt: T, ...o });
const read = (f: Partial<RuleForm>) => readRuleForm({ ...formFromRule(undefined), ...f }, TODAY);

test("each condition type round-trips through the form", () => {
  const conditions: Condition[] = [
    { type: "price", direction: "below", threshold: 150050 },
    { type: "percentChange", direction: "above", pct: 2.5 },
    { type: "percentChange", direction: "below", pct: -3 },
    { type: "prevDayBreak", direction: "above" },
    { type: "week52Break", direction: "below" },
    { type: "maCross", direction: "above", period: 200 },
    { type: "rsiLevel", direction: "below", level: 30 },
    { type: "volumeSpike", multiple: 2.5 },
  ];
  for (const condition of conditions) {
    const r = rule(condition, { kind: "reminder", validUntil: "2026-12-31", repeat: { cooldownMinutes: 15 } });
    expect(readRuleForm(formFromRule(r), TODAY)).toEqual({ ok: true, value: { kind: "reminder", condition, validUntil: "2026-12-31", repeat: { cooldownMinutes: 15 } } });
  }
});

test("a new form defaults to a price target above, and takes defaults", () => {
  const f = formFromRule(undefined);
  expect([f.kind, f.type, f.direction, f.price, f.validUntil, f.repeat]).toEqual(["target", "price", "above", "", "", ""]);
  expect(formFromRule(undefined, { price: "1500.00", direction: "below" })).toMatchObject({ price: "1500.00", direction: "below" });
});

test("% below is stored negative; the form shows it positive", () => {
  const r = read({ type: "percentChange", direction: "below", pct: "2" });
  expect(r).toMatchObject({ ok: true, value: { condition: { type: "percentChange", direction: "below", pct: -2 } } });
  expect(formFromRule(rule({ type: "percentChange", direction: "below", pct: -2 })).pct).toBe("2");
});

test("error messages", () => {
  expect(read({ price: "abc" })).toMatchObject({ ok: false, errors: { price: expect.any(String) } });
  expect(read({ type: "percentChange", pct: "lots" })).toEqual({ ok: false, errors: { pct: "Enter a percentage like 2 or 2.5" } });
  expect(read({ type: "percentChange", pct: "0" })).toEqual({ ok: false, errors: { pct: "Enter a percentage like 2 or 2.5" } });
  expect(read({ type: "rsiLevel", level: "100" })).toEqual({ ok: false, errors: { level: "Enter a number from 1 to 99" } });
  expect(read({ type: "volumeSpike", multiple: "1" })).toEqual({ ok: false, errors: { multiple: "Enter a multiple from 1.1 to 20" } });
  expect(read({ type: "prevDayBreak", validUntil: "2026-12-23" })).toEqual({ ok: false, errors: { validUntil: "Pick today or a later date" } });
});

test("only the chosen condition's field is checked", () => {
  expect(read({ type: "week52Break", price: "abc", level: "999" }).ok).toBe(true);
});

test("an empty validUntil and repeat are left out of the value", () => {
  const r = read({ price: "1,500" });
  expect(r).toEqual({ ok: true, value: { kind: "target", condition: { type: "price", direction: "above", threshold: 150000 } } });
  expect(read({ type: "prevDayBreak", validUntil: TODAY }).ok).toBe(true);
});

test("labels for every condition type", () => {
  expect(CONDITION_LABEL).toEqual({
    price: "Price", percentChange: "% change", prevDayBreak: "Yesterday's high/low", week52Break: "52-week high/low",
    maCross: "Moving average", rsiLevel: "RSI", volumeSpike: "Volume spike",
  });
});

test("a typed negative % means a fall, whatever direction was picked", () => {
  expect(read({ type: "percentChange", direction: "above", pct: "-3" })).toEqual({ ok: true, value: { kind: "target", condition: { type: "percentChange", direction: "below", pct: -3 } } });
  expect(read({ type: "percentChange", direction: "above", pct: "−2.5" })).toEqual({ ok: true, value: { kind: "target", condition: { type: "percentChange", direction: "below", pct: -2.5 } } });
  expect(read({ type: "percentChange", direction: "below", pct: "3" })).toEqual({ ok: true, value: { kind: "target", condition: { type: "percentChange", direction: "below", pct: -3 } } });
});

test("an existing alert past its Valid until date shows its errors as soon as it opens", () => {
  expect(showErrorsAtOpen(formFromRule(rule({ type: "price", direction: "above", threshold: 100 }, { validUntil: "2026-12-20" })), TODAY)).toBe(true);
  expect(showErrorsAtOpen(formFromRule(rule({ type: "price", direction: "above", threshold: 100 }, { validUntil: "2026-12-31" })), TODAY)).toBe(false);
  expect(showErrorsAtOpen(formFromRule(undefined), TODAY)).toBe(false);
});
