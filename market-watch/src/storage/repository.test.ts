import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { test, expect } from "bun:test";
import { openRepository } from "./repository";
import type { AlertEvent, AlertRule, Quote, WatchlistItem } from "@/domain/types";

const T = "2026-12-22T05:00:00.000Z";
const rule: AlertRule = { id: "r1", instrumentId: "NSE:TCS", kind: "target", direction: "above", threshold: 100, enabled: true, bookmarked: false, createdAt: T };
const items: WatchlistItem[] = [{ instrumentId: "NSE:TCS", pinned: true, pinnedAt: T, position: 0 }, { instrumentId: "NSE:INFY", pinned: false, position: 0 }];
const event = (i: number): AlertEvent => ({ id: `e${i}`, ruleId: "r1", instrumentId: "NSE:TCS", kind: "target", direction: "above", threshold: 100, price: 101, at: new Date(Date.parse(T) + i * 1000).toISOString() });
const quote: Quote = { instrumentId: "NSE:TCS", price: 1, prevClose: 1, currency: "INR", source: "s", feedMode: "demo", exchangeTimestamp: T, receivedAt: T };

test("round-trips watchlist, rules, history and quote cache across reopen", async () => {
  const f = new IDBFactory();
  const a = await openRepository(f);
  expect(a.persistent).toBe(true);
  await a.saveWatchlist(items);
  await a.putRule(rule);
  await a.addEvent(event(1));
  await a.cacheQuote(quote);
  const b = await openRepository(f);
  const all = await b.loadAll();
  expect(all.watchlist.sort((x, y) => x.instrumentId.localeCompare(y.instrumentId))).toEqual([items[1], items[0]]);
  expect(all.rules).toEqual([rule]);
  expect(all.history).toEqual([event(1)]);
  expect(await b.loadQuoteCache()).toEqual([quote]);
});

test("saveWatchlist replaces the whole list", async () => {
  const r = await openRepository(new IDBFactory());
  await r.saveWatchlist(items);
  await r.saveWatchlist([items[1]]);
  expect((await r.loadAll()).watchlist).toEqual([items[1]]);
});

test("deleteRule removes it", async () => {
  const r = await openRepository(new IDBFactory());
  await r.putRule(rule);
  await r.deleteRule("r1");
  expect((await r.loadAll()).rules).toEqual([]);
});

test("history keeps the 200 newest, newest first", async () => {
  const r = await openRepository(new IDBFactory());
  for (let i = 0; i < 205; i++) await r.addEvent(event(i));
  const h = (await r.loadAll()).history;
  expect(h.length).toBe(200);
  expect(h[0].id).toBe("e204");
  expect(h.at(-1)!.id).toBe("e5");
});

test("clearUserData empties everything", async () => {
  const r = await openRepository(new IDBFactory());
  await r.saveWatchlist(items);
  await r.putRule(rule);
  await r.addEvent(event(1));
  await r.cacheQuote(quote);
  await r.clearUserData();
  expect(await r.loadAll()).toEqual({ watchlist: [], rules: [], history: [] });
  expect(await r.loadQuoteCache()).toEqual([]);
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
