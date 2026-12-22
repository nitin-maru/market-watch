import { test, expect } from "bun:test";
import { addItem, removeItem, setPinned, moveItem, splitSections } from "./ordering";
import type { WatchlistItem } from "@/domain/types";

const T = "2026-12-22T10:00:00.000Z";
const ids = (l: WatchlistItem[]) => l.map((i) => i.instrumentId);
const build = (...xs: string[]) => xs.reduce<WatchlistItem[]>((l, x) => addItem(l, x), []);

test("addItem appends unpinned and twice keeps one entry", () => {
  const l = addItem(build("A", "B"), "A");
  expect(ids(splitSections(l).others)).toEqual(["A", "B"]);
  expect(l.length).toBe(2);
});

test("newly pinned item is first in pinned section", () => {
  let l = build("A", "B", "C");
  l = setPinned(l, "A", true, T);
  l = setPinned(l, "C", true, T);
  const s = splitSections(l);
  expect(ids(s.pinned)).toEqual(["C", "A"]);
  expect(ids(s.others)).toEqual(["B"]);
  expect(s.pinned.map((i) => i.position)).toEqual([0, 1]);
  expect(s.pinned[0].pinnedAt).toBe(T);
});

test("unpinned item goes to top of others", () => {
  let l = setPinned(build("A", "B", "C"), "C", true, T);
  l = setPinned(l, "C", false, T);
  const s = splitSections(l);
  expect(ids(s.others)).toEqual(["C", "A", "B"]);
  expect(s.others.find((i) => i.instrumentId === "C")?.pinnedAt).toBeUndefined();
});

test("moveItem swaps within a section and never crosses sections", () => {
  let l = setPinned(build("A", "B", "C"), "A", true, T);
  expect(moveItem(l, "B", -1)).toEqual(l); // top of others: no-op
  expect(moveItem(l, "A", 1)).toEqual(l); // bottom of pinned: no-op
  l = moveItem(l, "C", -1);
  expect(ids(splitSections(l).others)).toEqual(["C", "B"]);
});

test("removeItem renumbers positions", () => {
  const l = removeItem(build("A", "B", "C"), "A");
  expect(splitSections(l).others.map((i) => [i.instrumentId, i.position])).toEqual([["B", 0], ["C", 1]]);
});

test("functions do not mutate input", () => {
  const l = build("A", "B");
  const copy = structuredClone(l);
  setPinned(l, "A", true, T);
  moveItem(l, "B", -1);
  removeItem(l, "A");
  expect(l).toEqual(copy);
});
