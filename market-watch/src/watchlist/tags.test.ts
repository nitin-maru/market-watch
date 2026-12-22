import { test, expect } from "bun:test";
import { allTags, filterByTag, parseTags, setItemTags, MAX_TAGS } from "./tags";
import type { WatchlistItem } from "@/domain/types";

const item = (instrumentId: string, tags?: string[]): WatchlistItem => ({ instrumentId, pinned: false, position: 0, tags });

test("parseTags splits on commas, trims, collapses spaces and drops duplicates ignoring case", () => {
  expect(parseTags(" IT ,  long   term,it, ,Banking ")).toEqual({ ok: true, tags: ["IT", "long term", "Banking"] });
  expect(parseTags("")).toEqual({ ok: true, tags: [] });
});

test("parseTags limits count and length", () => {
  expect(parseTags("a,b,c,d,e,f")).toEqual({ ok: false, error: `Use up to ${MAX_TAGS} tags.` });
  expect(parseTags("x".repeat(21))).toEqual({ ok: false, error: "Keep each tag to 20 characters or fewer." });
});

test("setItemTags changes one item and clears with an empty list", () => {
  const items = [item("NSE:TCS"), item("NSE:INFY", ["IT"])];
  const a = setItemTags(items, "NSE:TCS", ["IT", "core"]);
  expect(a.map((i) => i.tags)).toEqual([["IT", "core"], ["IT"]]);
  expect(setItemTags(a, "NSE:INFY", [])[1].tags).toBeUndefined();
});

test("allTags lists each tag once (first spelling wins), sorted ignoring case", () => {
  expect(allTags([item("a", ["it", "Core"]), item("b", ["IT", "banking"])])).toEqual(["banking", "Core", "it"]);
});

test("filterByTag matches ignoring case; no tag means everything", () => {
  const items = [item("a", ["IT"]), item("b"), item("c", ["it", "x"])];
  expect(filterByTag(items, "it").map((i) => i.instrumentId)).toEqual(["a", "c"]);
  expect(filterByTag(items, undefined)).toBe(items);
});
