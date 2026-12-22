import { wrap, type DBSchema, type IDBPDatabase } from "idb";
import type { AlertEvent, AlertRule, Quote, WatchlistItem } from "@/domain/types";
import { HISTORY_LIMIT, type Repository } from "./types";

export const DB_NAME = "market-watch";
export const SCHEMA_VERSION = 1;

interface Schema extends DBSchema {
  watchlist: { key: string; value: WatchlistItem };
  rules: { key: string; value: AlertRule };
  history: { key: string; value: AlertEvent; indexes: { at: string } };
  quoteCache: { key: string; value: Quote };
}

function upgrade(db: IDBDatabase, oldVersion: number) {
  // Add `case N:` blocks for future migrations; fall-through is intentional.
  switch (oldVersion) {
    case 0: {
      db.createObjectStore("watchlist", { keyPath: "instrumentId" });
      db.createObjectStore("rules", { keyPath: "id" });
      db.createObjectStore("history", { keyPath: "id" }).createIndex("at", "at");
      db.createObjectStore("quoteCache", { keyPath: "instrumentId" });
    }
  }
}

function open(factory: IDBFactory): Promise<IDBPDatabase<Schema>> {
  const req = factory.open(DB_NAME, SCHEMA_VERSION);
  req.onupgradeneeded = (ev) => upgrade(req.result, ev.oldVersion);
  return new Promise((resolve, reject) => {
    req.onblocked = () => reject(new Error("IndexedDB open blocked"));
    wrap(req).then((db) => resolve(db as unknown as IDBPDatabase<Schema>), reject);
  });
}

export async function openIdbRepository(factory: IDBFactory): Promise<Repository> {
  const db = await open(factory);
  return {
    persistent: true,
    async loadAll() {
      const [watchlist, rules, history] = await Promise.all([
        db.getAll("watchlist"),
        db.getAll("rules"),
        db.getAllFromIndex("history", "at"),
      ]);
      return { watchlist, rules, history: history.reverse() };
    },
    async saveWatchlist(items) {
      const tx = db.transaction("watchlist", "readwrite");
      await tx.store.clear();
      await Promise.all(items.map((i) => tx.store.put(i)));
      await tx.done;
    },
    async putRule(rule) {
      await db.put("rules", rule);
    },
    async deleteRule(id) {
      await db.delete("rules", id);
    },
    async addEvent(e) {
      const tx = db.transaction("history", "readwrite");
      await tx.store.put(e);
      let excess = (await tx.store.count()) - HISTORY_LIMIT;
      let cursor = await tx.store.index("at").openCursor();
      while (cursor && excess > 0) {
        await cursor.delete();
        excess--;
        cursor = await cursor.continue();
      }
      await tx.done;
    },
    async cacheQuote(q) {
      await db.put("quoteCache", q);
    },
    loadQuoteCache: () => db.getAll("quoteCache"),
    async clearUserData() {
      const tx = db.transaction(["watchlist", "rules", "history", "quoteCache"], "readwrite");
      await Promise.all([
        tx.objectStore("watchlist").clear(),
        tx.objectStore("rules").clear(),
        tx.objectStore("history").clear(),
        tx.objectStore("quoteCache").clear(),
      ]);
      await tx.done;
    },
  };
}
