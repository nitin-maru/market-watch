import { wrap, type DBSchema, type IDBPDatabase } from "idb";
import type { AlertEvent, AlertRule, Quote, WatchlistItem } from "@/domain/types";
import { HISTORY_LIMIT, type Repository } from "./types";

export const DB_NAME = "market-watch";
export const SCHEMA_VERSION = 2;

interface Schema extends DBSchema {
  watchlist: { key: string; value: WatchlistItem };
  rules: { key: string; value: AlertRule };
  history: { key: string; value: AlertEvent; indexes: { at: string } };
  quoteCache: { key: string; value: Quote };
  // Added in v2; their record shapes are defined by the features that use them.
  lists: { key: string; value: { id: string } };
  notes: { key: string; value: { id: string } };
  holdings: { key: string; value: { instrumentId: string } };
  settings: { key: string; value: { key: string } };
}

/** Stores holding the user's own data (everything "Reset local data" clears). */
const USER_STORES = ["watchlist", "rules", "history", "quoteCache", "lists", "notes", "holdings", "settings"] as const;

function upgrade(db: IDBDatabase, oldVersion: number) {
  // Add `case N:` blocks for future migrations; fall-through is intentional.
  switch (oldVersion) {
    case 0: {
      db.createObjectStore("watchlist", { keyPath: "instrumentId" });
      db.createObjectStore("rules", { keyPath: "id" });
      db.createObjectStore("history", { keyPath: "id" }).createIndex("at", "at");
      db.createObjectStore("quoteCache", { keyPath: "instrumentId" });
    }
    // falls through
    case 1: {
      db.createObjectStore("lists", { keyPath: "id" });
      db.createObjectStore("notes", { keyPath: "id" });
      db.createObjectStore("holdings", { keyPath: "instrumentId" });
      db.createObjectStore("settings", { keyPath: "key" });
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
  const closeListeners = new Set<() => void>();
  // A newer version of the app wants to upgrade the database: step aside so it isn't blocked.
  db.addEventListener("versionchange", () => {
    db.close();
    closeListeners.forEach((l) => l());
  });
  return {
    persistent: true,
    onClose(listener) {
      closeListeners.add(listener);
      return () => void closeListeners.delete(listener);
    },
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
      const tx = db.transaction([...USER_STORES], "readwrite");
      await Promise.all(USER_STORES.map((name) => tx.objectStore(name).clear()));
      await tx.done;
    },
  };
}
