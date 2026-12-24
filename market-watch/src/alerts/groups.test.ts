import { test, expect } from "bun:test";
import { alertFilters, selectRules } from "./groups";
import type { AlertRule, Watchlist } from "@/domain/types";

const T = "2026-12-22T05:00:00.000Z";
const rule = (id: string, instrumentId: string, createdAt = T): AlertRule => ({
  id, instrumentId, kind: "target", condition: { type: "price", direction: "above", threshold: 100 }, enabled: true, bookmarked: false, createdAt,
});
const lists: Watchlist[] = [
  { id: "main", name: "Main", position: 0, createdAt: T, items: [
    { instrumentId: "NSE:TCS", pinned: false, position: 0, tags: ["IT", "Core"] },
    { instrumentId: "NSE:SBIN", pinned: false, position: 1 },
  ] },
  { id: "idx", name: "Indices", position: 1, createdAt: T, items: [
    { instrumentId: "NSE:NIFTY50", pinned: false, position: 0 },
    { instrumentId: "NSE:INFY", pinned: false, position: 1, tags: ["it"] },
  ] },
  { id: "empty", name: "Empty", position: 2, createdAt: T, items: [{ instrumentId: "NSE:ITC", pinned: false, position: 0, tags: ["Unused"] }] },
];
const rules = [
  rule("a", "NSE:TCS", "2026-12-22T05:00:02.000Z"),
  rule("b", "NSE:SBIN"),
  rule("c", "NSE:NIFTY50"),
  rule("d", "NSE:INFY"),
  rule("e", "NSE:TCS", "2026-12-22T05:00:01.000Z"),
  rule("f", "NSE:WIPRO"), // in no list
];
const ids = (xs: AlertRule[]) => xs.map((r) => r.id);

test("all returns every rule ordered by symbol, then createdAt", () => {
  expect(ids(selectRules(rules, lists, { kind: "all" }))).toEqual(["d", "c", "b", "e", "a", "f"]);
});

test("tag filter selects rules whose instrument carries the tag in any list (case-insensitive)", () => {
  expect(ids(selectRules(rules, lists, { kind: "tag", tag: "IT" }))).toEqual(["d", "e", "a"]);
});

test("list filter selects rules for that list's instruments", () => {
  expect(ids(selectRules(rules, lists, { kind: "list", listId: "idx" }))).toEqual(["d", "c"]);
  expect(ids(selectRules(rules, lists, { kind: "list", listId: "gone" }))).toEqual([]);
});

test("sector filter excludes indices", () => {
  expect(ids(selectRules(rules, lists, { kind: "sector", sector: "IT" }))).toEqual(["d", "e", "a", "f"]);
  expect(ids(selectRules(rules, lists, { kind: "sector", sector: "Banking" }))).toEqual(["b"]);
});

test("filters with zero matches are not offered; All always is", () => {
  const f = alertFilters(rules, lists);
  expect(f.map((x) => [x.label, x.count])).toEqual([
    ["All", 6],
    ["Main", 3],
    ["Indices", 2],
    ["#Core", 2],
    ["#IT", 3],
    ["Banking", 1],
    ["IT", 4],
  ]);
  expect(alertFilters([], lists).map((x) => x.label)).toEqual(["All"]);
});

test("selectRules never returns rules outside the filter", () => {
  for (const { filter } of alertFilters(rules, lists)) {
    const picked = selectRules(rules, lists, filter);
    const again = selectRules(picked, lists, filter);
    expect(ids(again)).toEqual(ids(picked));
    for (const r of picked) expect(rules).toContain(r);
  }
});
