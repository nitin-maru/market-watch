import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { test, expect } from "bun:test";
import { openRepository } from "./repository";
import { createMemoryRepository } from "./memory-repository";
import type { Repository, UserData } from "./types";
import type { AlertEvent, AlertRule, Quote, Watchlist } from "@/domain/types";
import type { Note } from "@/notes/note";

const T = "2026-12-22T05:00:00.000Z";
const rule: AlertRule = { id: "r1", instrumentId: "NSE:TCS", kind: "target", condition: { type: "price", direction: "above", threshold: 100 }, enabled: true, bookmarked: false, createdAt: T };
const listA: Watchlist = { id: "a", name: "Main", position: 0, createdAt: T, items: [{ instrumentId: "NSE:TCS", pinned: true, pinnedAt: T, position: 0, tags: ["IT"] }] };
const listB: Watchlist = { id: "b", name: "Banks", position: 1, createdAt: T, items: [] };
const note: Note = { id: "instrument:NSE:TCS", doc: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "hi" }] }] }, updatedAt: T };
const event = (i: number): AlertEvent => ({ id: `e${i}`, ruleId: "r1", instrumentId: "NSE:TCS", kind: "target", condition: { type: "price", direction: "above", threshold: 100 }, value: 101, level: 100, price: 101, at: new Date(Date.parse(T) + i * 1000).toISOString() });
const quote: Quote = { instrumentId: "NSE:TCS", price: 1, prevClose: 1, currency: "INR", source: "s", feedMode: "demo", exchangeTimestamp: T, receivedAt: T };
const EMPTY: UserData = { lists: [], rules: [], history: [], notes: [], settings: {} };

const byId = <X extends { id: string }>(xs: X[]) => [...xs].sort((a, b) => a.id.localeCompare(b.id));

// Every behaviour must hold for both implementations.
const impls: [string, () => Promise<Repository>][] = [
  ["IndexedDB", () => openRepository(new IDBFactory())],
  ["memory", async () => createMemoryRepository()],
];

for (const [name, open] of impls) {
  test(`${name}: lists, rules, history, notes, settings and quote cache round-trip`, async () => {
    const r = await open();
    await r.saveList(listA);
    await r.saveList(listB);
    await r.putRule(rule);
    await r.addEvent(event(1));
    await r.putNote(note);
    await r.putSettings({ activeListId: "b", notifications: true });
    await r.cacheQuote(quote);
    const all = await r.loadAll();
    expect(byId(all.lists)).toEqual([listA, listB]);
    expect(all.rules).toEqual([rule]);
    expect(all.history).toEqual([event(1)]);
    expect(all.notes).toEqual([note]);
    expect(all.settings).toEqual({ activeListId: "b", notifications: true });
    expect(await r.loadQuoteCache()).toEqual([quote]);
  });

  test(`${name}: saveList replaces a list; deleteList, deleteRule and deleteNote remove`, async () => {
    const r = await open();
    await r.saveList(listA);
    await r.saveList({ ...listA, name: "Renamed", items: [] });
    expect((await r.loadAll()).lists).toEqual([{ ...listA, name: "Renamed", items: [] }]);
    await r.deleteList("a");
    await r.putRule(rule);
    await r.deleteRule("r1");
    await r.putNote(note);
    await r.deleteNote(note.id);
    const all = await r.loadAll();
    expect([all.lists, all.rules, all.notes]).toEqual([[], [], []]);
  });

  test(`${name}: history keeps the 200 newest, newest first`, async () => {
    const r = await open();
    for (let i = 0; i < 205; i++) await r.addEvent(event(i));
    const h = (await r.loadAll()).history;
    expect(h.length).toBe(200);
    expect(h[0].id).toBe("e204");
    expect(h.at(-1)!.id).toBe("e5");
  });

  test(`${name}: replaceAll swaps in new data, and clearUserData empties everything`, async () => {
    const r = await open();
    await r.saveList(listA);
    await r.putRule(rule);
    await r.cacheQuote(quote);
    const incoming: UserData = { lists: [listB], rules: [], history: [event(2)], notes: [note], settings: { activeListId: "b" } };
    await r.replaceAll(incoming);
    expect(await r.loadAll()).toEqual(incoming);
    await r.clearUserData();
    expect(await r.loadAll()).toEqual(EMPTY);
    expect(await r.loadQuoteCache()).toEqual([]);
  });
}

test("IndexedDB data survives reopening", async () => {
  const f = new IDBFactory();
  const a = await openRepository(f);
  expect(a.persistent).toBe(true);
  await a.saveList(listA);
  await a.putNote(note);
  const b = await openRepository(f);
  const all = await b.loadAll();
  expect(all.lists).toEqual([listA]);
  expect(all.notes).toEqual([note]);
});

test("falls back to memory when IndexedDB is unavailable", async () => {
  const broken = { open: () => { throw new Error("blocked"); } } as unknown as IDBFactory;
  const r = await openRepository(broken);
  expect(r.persistent).toBe(false);
  await r.putRule(rule);
  expect((await r.loadAll()).rules).toEqual([rule]);
  const none = await openRepository(null);
  expect(none.persistent).toBe(false);
});
