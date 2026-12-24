import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { test, expect } from "bun:test";
import { openRepository } from "./repository";
import { DB_NAME, SCHEMA_VERSION } from "./idb-repository";
import type { AlertRule, WatchlistItem } from "@/domain/types";

const T = "2026-12-22T05:00:00.000Z";
// Rules and events as Phase 2 (and earlier) stored them: a flat price level.
const rule = { id: "r1", instrumentId: "NSE:TCS", kind: "target", direction: "above", threshold: 100, enabled: true, bookmarked: false, createdAt: T };
const upgraded: AlertRule = { id: "r1", instrumentId: "NSE:TCS", kind: "target", condition: { type: "price", direction: "above", threshold: 100 }, enabled: true, bookmarked: false, createdAt: T };
const item: WatchlistItem = { instrumentId: "NSE:TCS", pinned: false, position: 0 };

function req<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((res, rej) => {
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

/** Build a database exactly as v0.1 (schema 1) left it, with some saved data. */
async function seedV1(f: IDBFactory) {
  const open = f.open(DB_NAME, 1);
  open.onupgradeneeded = () => {
    const db = open.result;
    db.createObjectStore("watchlist", { keyPath: "instrumentId" });
    db.createObjectStore("rules", { keyPath: "id" });
    db.createObjectStore("history", { keyPath: "id" }).createIndex("at", "at");
    db.createObjectStore("quoteCache", { keyPath: "instrumentId" });
  };
  const db = await req(open);
  const tx = db.transaction(["watchlist", "rules"], "readwrite");
  tx.objectStore("watchlist").put(item);
  tx.objectStore("rules").put(rule);
  await new Promise((r) => (tx.oncomplete = r));
  db.close();
}

test("schema is version 4", () => {
  expect(SCHEMA_VERSION).toBe(4);
});

test("upgrading a v1 database moves the watchlist into a default list and keeps rules", async () => {
  const f = new IDBFactory();
  await seedV1(f);
  const repo = await openRepository(f);
  expect(repo.persistent).toBe(true);
  const all = await repo.loadAll();
  expect(all.lists.map((l) => [l.id, l.name, l.position, l.items])).toEqual([["default", "My watchlist", 0, [item]]]);
  expect(all.rules).toEqual([upgraded]);

  const db = await req(f.open(DB_NAME, SCHEMA_VERSION));
  expect([...db.objectStoreNames].sort()).toEqual(["history", "holdings", "lists", "notes", "quoteCache", "rules", "settings"]);
  db.close();
});

test("upgrading a v2 database (watchlist store, empty lists store) also migrates the watchlist", async () => {
  const f = new IDBFactory();
  await seedV1(f);
  const open = f.open(DB_NAME, 2);
  open.onupgradeneeded = () => {
    const db = open.result;
    for (const [name, keyPath] of [["lists", "id"], ["notes", "id"], ["holdings", "instrumentId"], ["settings", "key"]]) db.createObjectStore(name, { keyPath });
  };
  (await req(open)).close();
  const all = await (await openRepository(f)).loadAll();
  expect(all.lists.map((l) => l.items)).toEqual([[item]]);
});

test("version-3 database: flat rules and events become price conditions", async () => {
  const f = new IDBFactory();
  const open = f.open(DB_NAME, 3);
  open.onupgradeneeded = () => {
    const db = open.result;
    db.createObjectStore("rules", { keyPath: "id" });
    db.createObjectStore("history", { keyPath: "id" }).createIndex("at", "at");
    db.createObjectStore("quoteCache", { keyPath: "instrumentId" });
    for (const [name, keyPath] of [["lists", "id"], ["notes", "id"], ["holdings", "instrumentId"], ["settings", "key"]]) db.createObjectStore(name, { keyPath });
  };
  const db = await req(open);
  const tx = db.transaction(["rules", "history"], "readwrite");
  tx.objectStore("rules").put({ ...rule, firedAt: T });
  tx.objectStore("history").put({ id: "e1", ruleId: "r1", instrumentId: "NSE:TCS", kind: "target", direction: "above", threshold: 100, price: 120, at: T });
  await new Promise((r) => (tx.oncomplete = r));
  db.close();

  const all = await (await openRepository(f)).loadAll();
  expect(all.rules).toEqual([{ ...upgraded, firedAt: T }]);
  expect(all.history).toEqual([{ id: "e1", ruleId: "r1", instrumentId: "NSE:TCS", kind: "target", condition: { type: "price", direction: "above", threshold: 100 }, value: 120, level: 100, price: 120, at: T }]);
});

test("a fresh database starts with no lists (the app creates the default one)", async () => {
  expect((await (await openRepository(new IDBFactory())).loadAll()).lists).toEqual([]);
});

test("an open repository closes and reports it when a newer version opens", async () => {
  const f = new IDBFactory();
  const repo = await openRepository(f);
  let closed = 0;
  repo.onClose(() => closed++);
  const newer = await req(f.open(DB_NAME, SCHEMA_VERSION + 1)); // would hang if the old connection stayed open
  expect(closed).toBe(1);
  newer.close();
});
