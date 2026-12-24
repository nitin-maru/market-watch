import { test, expect } from "bun:test";
import { buildBackup, parseBackup, BACKUP_FORMAT, MAX_BACKUP_BYTES } from "./backup";
import type { UserData } from "@/storage/types";
import type { AlertEvent, AlertRule } from "@/domain/types";
import type { SavedScreen } from "@/research/screener";

const T = "2026-12-22T05:00:00.000Z";
const rule: AlertRule = { id: "r1", instrumentId: "NSE:TCS", kind: "target", condition: { type: "price", direction: "above", threshold: 450000 }, enabled: true, bookmarked: false, createdAt: T };
const ev = (i: number): AlertEvent => ({ id: `e${i}`, ruleId: "r1", instrumentId: "NSE:TCS", kind: "target", condition: { type: "price", direction: "above", threshold: 450000 }, value: 450100, level: 450000, price: 450100, at: new Date(Date.parse(T) + i * 1000).toISOString() });
const data: UserData = {
  lists: [
    { id: "default", name: "My watchlist", position: 0, createdAt: T, items: [{ instrumentId: "NSE:TCS", pinned: true, pinnedAt: T, position: 0, tags: ["IT"] }, { instrumentId: "NSE:M&M", pinned: false, position: 0 }] },
    { id: "b", name: "Banks", position: 1, createdAt: T, items: [] },
  ],
  rules: [rule],
  history: [ev(2), ev(1)],
  notes: [{ id: "instrument:NSE:TCS", doc: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "hi" }] }] }, updatedAt: T }],
  settings: { activeListId: "b", notifications: true },
};

const wrap = (d: unknown, extra: object = {}) => JSON.stringify({ format: BACKUP_FORMAT, version: 2, exportedAt: T, data: d, ...extra });

test("a backup round-trips and reports what it holds", () => {
  const r = parseBackup(buildBackup(data, T));
  expect(r).toEqual({ ok: true, data, summary: { lists: 2, instruments: 2, rules: 1, history: 2, notes: 1, exportedAt: T } });
});

test("buildBackup writes a labelled, versioned JSON file", () => {
  const parsed = JSON.parse(buildBackup(data, T));
  expect([parsed.format, parsed.version, parsed.exportedAt]).toEqual(["market-watch-backup", 2, T]);
});

test("rejects things that are not a Market Watch backup", () => {
  expect(parseBackup("not json")).toEqual({ ok: false, error: "This file isn't valid JSON." });
  expect(parseBackup(JSON.stringify({ hello: 1 }))).toEqual({ ok: false, error: "This isn't a Market Watch backup file." });
  expect(parseBackup(wrap(data, { version: 3 }))).toEqual({ ok: false, error: "This backup was made by a newer version of Market Watch." });
});

test("rejects backups that are too large", () => {
  expect(parseBackup("x".repeat(MAX_BACKUP_BYTES + 1))).toEqual({ ok: false, error: "This file is too large to be a Market Watch backup." });
});

test("rejects malformed contents with a reason", () => {
  const bad = (patch: Partial<UserData>) => parseBackup(wrap({ ...data, ...patch }));
  for (const r of [
    bad({ lists: [] }),
    bad({ rules: [{ ...rule, condition: { type: "price", direction: "above", threshold: 12.5 } }] }),
    bad({ rules: [{ ...rule, kind: "buy" as never }] }),
    bad({ lists: [{ ...data.lists[0], items: [{ instrumentId: "<img src=x>", pinned: false, position: 0 }] }] }),
    bad({ notes: [{ id: "instrument:NSE:TCS", doc: { type: "doc", content: [{ type: "script" }] } as never, updatedAt: T }] }),
    bad({ notes: [{ ...data.notes[0], id: "elsewhere" }] }),
    bad({ lists: [data.lists[0], { ...data.lists[1], id: "default" }] }),
    bad({ rules: [rule, rule] }),
  ]) {
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toStartWith("This backup has a problem:");
  }
});

test("history is sorted newest first and capped at 200", () => {
  const many = Array.from({ length: 205 }, (_, i) => ev(i));
  const r = parseBackup(wrap({ ...data, history: many }));
  expect(r.ok && r.data.history.length).toBe(200);
  expect(r.ok && r.data.history[0].id).toBe("e204");
});

test("an active list id that doesn't exist is dropped", () => {
  const r = parseBackup(wrap({ ...data, settings: { activeListId: "nope" } }));
  expect(r.ok && r.data.settings).toEqual({});
});

test("run-time alert baselines are not imported", () => {
  const r = parseBackup(wrap({ ...data, rules: [{ ...rule, lastObserved: { price: 1, at: T } }] }));
  expect(r.ok && r.data.rules[0]).toEqual(rule);
});

test("saved screens: old backups without them still import; valid ones round-trip; bad ones are rejected", () => {
  const old = parseBackup(wrap(data));
  expect(old.ok && old.data.settings.savedScreens).toBeFalsy();

  const screen: SavedScreen = { id: "s1", name: "Momentum", filters: { sectors: ["IT"], minPrice: 100000, minChangePct: 1, near52w: "high", vsSma50: "above" }, createdAt: T };
  const withScreen = { ...data, settings: { ...data.settings, savedScreens: [screen] } } as UserData;
  const round = parseBackup(buildBackup(withScreen, T));
  expect(round.ok && round.data.settings.savedScreens).toEqual([screen]);

  const bad = parseBackup(wrap({ ...data, settings: { savedScreens: [{ ...screen, filters: { minPrice: "abc" } }] } }));
  expect(!bad.ok && bad.error).toStartWith("This backup has a problem:");
  const badSector = parseBackup(wrap({ ...data, settings: { savedScreens: [{ ...screen, filters: { sectors: ["Crypto"] } }] } }));
  expect(badSector.ok).toBe(false);
});

test("v1 backup with flat rules imports as price conditions", () => {
  const flatRule = { id: "r1", instrumentId: "NSE:TCS", kind: "target", direction: "above", threshold: 450000, enabled: true, bookmarked: false, createdAt: T };
  const flatEvent = { id: "e1", ruleId: "r1", instrumentId: "NSE:TCS", kind: "target", direction: "above", threshold: 450000, price: 450100, at: T };
  const r = parseBackup(wrap({ ...data, rules: [flatRule], history: [flatEvent] }, { version: 1 }));
  expect(r.ok).toBe(true);
  if (!r.ok) return;
  expect(r.data.rules).toEqual([rule]);
  expect(r.data.history).toEqual([{ ...ev(0), id: "e1" }]);
});

test("rsi level 150 is rejected with a path to the field", () => {
  const r = parseBackup(wrap({ ...data, rules: [{ ...rule, condition: { type: "rsiLevel", direction: "above", level: 150 } }] }));
  expect(r.ok).toBe(false);
  if (!r.ok) expect(r.error).toStartWith("This backup has a problem: rules.0.condition.level");
});

test("other bad conditions are rejected", () => {
  for (const condition of [
    { type: "percentChange", direction: "above", pct: 0 },
    { type: "maCross", direction: "above", period: 30 },
    { type: "volumeSpike", multiple: 1 },
    { type: "teleport", direction: "above" },
  ]) expect(parseBackup(wrap({ ...data, rules: [{ ...rule, condition }] })).ok).toBe(false);
  expect(parseBackup(wrap({ ...data, rules: [{ ...rule, validUntil: "31/12/2026" }] })).ok).toBe(false);
  expect(parseBackup(wrap({ ...data, rules: [{ ...rule, repeat: { cooldownMinutes: 7 } }] })).ok).toBe(false);
});

test("round-trips every condition type plus validUntil and repeat", () => {
  const conditions: AlertRule["condition"][] = [
    { type: "price", direction: "below", threshold: 100 },
    { type: "percentChange", direction: "below", pct: -2.5 },
    { type: "prevDayBreak", direction: "above" },
    { type: "week52Break", direction: "below" },
    { type: "maCross", direction: "above", period: 200 },
    { type: "rsiLevel", direction: "below", level: 30 },
    { type: "volumeSpike", multiple: 2.5 },
  ];
  const rules = conditions.map((condition, i): AlertRule => ({ ...rule, id: `r${i}`, condition, validUntil: "2026-12-31", repeat: { cooldownMinutes: 60 } }));
  const r = parseBackup(buildBackup({ ...data, rules }, T));
  expect(r.ok).toBe(true);
  if (r.ok) expect(r.data.rules).toEqual(rules);
});
