import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { test, expect } from "bun:test";
import { openRepository } from "./repository";
import { DB_NAME, SCHEMA_VERSION } from "./idb-repository";
import type { AlertRule, WatchlistItem } from "@/domain/types";

const T = "2026-12-22T05:00:00.000Z";
const rule: AlertRule = { id: "r1", instrumentId: "NSE:TCS", kind: "target", direction: "above", threshold: 100, enabled: true, bookmarked: false, createdAt: T };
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

test("schema is version 2", () => {
  expect(SCHEMA_VERSION).toBe(2);
});

test("upgrading a v1 database keeps saved data and adds the new stores", async () => {
  const f = new IDBFactory();
  await seedV1(f);
  const repo = await openRepository(f);
  expect(repo.persistent).toBe(true);
  const all = await repo.loadAll();
  expect(all.watchlist).toEqual([item]);
  expect(all.rules).toEqual([rule]);

  const db = await req(f.open(DB_NAME, SCHEMA_VERSION));
  expect([...db.objectStoreNames].sort()).toEqual(["history", "holdings", "lists", "notes", "quoteCache", "rules", "settings", "watchlist"]);
  db.close();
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
