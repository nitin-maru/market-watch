import { test, expect } from "bun:test";
import { createList, deleteList, renameList, updateListItems, watchedIds, MAX_LISTS } from "./lists";
import { addItem } from "./ordering";
import type { Watchlist } from "@/domain/types";

const T = "2026-12-22T05:00:00.000Z";
const list = (id: string, name: string, position: number, ids: string[] = []): Watchlist => ({
  id, name, position, createdAt: T, items: ids.map((instrumentId, i) => ({ instrumentId, pinned: false, position: i })),
});

test("createList appends a list with a trimmed name", () => {
  const r = createList([list("a", "Main", 0)], "  Banks  ", "b", T);
  expect(r.ok).toBe(true);
  if (!r.ok) return;
  expect(r.lists.map((l) => [l.id, l.name, l.position])).toEqual([["a", "Main", 0], ["b", "Banks", 1]]);
  expect(r.lists[1].items).toEqual([]);
});

test("list names must be non-empty, at most 30 characters and unique (ignoring case)", () => {
  const ls = [list("a", "Main", 0)];
  expect(createList(ls, "   ", "b", T)).toEqual({ ok: false, error: "Give the list a name." });
  expect(createList(ls, "x".repeat(31), "b", T)).toEqual({ ok: false, error: "Use 30 characters or fewer." });
  expect(createList(ls, "main", "b", T)).toEqual({ ok: false, error: "You already have a list with that name." });
  expect(renameList(ls, "a", "MAIN").ok).toBe(true); // renaming to itself (different case) is fine
});

test(`no more than ${MAX_LISTS} lists`, () => {
  const ls = Array.from({ length: MAX_LISTS }, (_, i) => list(`l${i}`, `L${i}`, i));
  expect(createList(ls, "One more", "x", T)).toEqual({ ok: false, error: `You can have up to ${MAX_LISTS} lists.` });
});

test("renameList changes only that list", () => {
  const r = renameList([list("a", "Main", 0), list("b", "Banks", 1)], "b", "PSU banks");
  expect(r.ok && r.lists.map((l) => l.name)).toEqual(["Main", "PSU banks"]);
  expect(renameList([list("a", "Main", 0)], "zz", "X")).toEqual({ ok: false, error: "That list no longer exists." });
});

test("deleteList removes a list and renumbers, but never the last one", () => {
  const r = deleteList([list("a", "A", 0), list("b", "B", 1), list("c", "C", 2)], "b");
  expect(r.ok && r.lists.map((l) => [l.id, l.position])).toEqual([["a", 0], ["c", 1]]);
  expect(deleteList([list("a", "A", 0)], "a")).toEqual({ ok: false, error: "You need at least one list." });
});

test("updateListItems applies an ordering change to one list only", () => {
  const ls = [list("a", "A", 0, ["NSE:TCS"]), list("b", "B", 1)];
  const next = updateListItems(ls, "b", (items) => addItem(items, "NSE:TCS"));
  expect(next[0]).toBe(ls[0]);
  expect(next[1].items.map((i) => i.instrumentId)).toEqual(["NSE:TCS"]);
  expect(updateListItems(ls, "b", (items) => items)).toBe(ls); // unchanged → same array
});

test("watchedIds is every instrument across all lists, once, sorted", () => {
  expect(watchedIds([list("a", "A", 0, ["NSE:TCS", "NSE:INFY"]), list("b", "B", 1, ["NSE:TCS", "BSE:SENSEX"])])).toEqual(["BSE:SENSEX", "NSE:INFY", "NSE:TCS"]);
});
