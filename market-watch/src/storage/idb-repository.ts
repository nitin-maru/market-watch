import { wrap, type DBSchema, type IDBPDatabase } from "idb";
import type { AlertEvent, AlertRule, Quote, Watchlist, WatchlistItem } from "@/domain/types";
import type { Note } from "@/notes/note";
import { upgradeEvent, upgradeRule } from "@/alerts/legacy";
import { DEFAULT_LIST_ID, DEFAULT_LIST_NAME } from "@/watchlist/lists";
import { HISTORY_LIMIT, type Repository, type Settings } from "./types";

export const DB_NAME = "market-watch";
export const SCHEMA_VERSION = 4;

const SETTINGS_KEY = "app";
type SettingsRecord = Settings & { key: string };

interface Schema extends DBSchema {
  lists: { key: string; value: Watchlist };
  rules: { key: string; value: AlertRule };
  history: { key: string; value: AlertEvent; indexes: { at: string } };
  notes: { key: string; value: Note };
  settings: { key: string; value: SettingsRecord };
  quoteCache: { key: string; value: Quote };
  holdings: { key: string; value: { instrumentId: string } }; // reserved for Phase 4
}

/** Stores holding the user's own data (everything "Reset local data" clears). */
const USER_STORES = ["lists", "rules", "history", "notes", "settings", "quoteCache", "holdings"] as const;

/**
 * Step-by-step migrations. Each `case N` upgrades from version N to N+1 and
 * falls through, so a database at any older version reaches the latest.
 */
function upgrade(db: IDBDatabase, oldVersion: number, tx: IDBTransaction) {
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
    // falls through
    case 2: {
      // v3: one flat watchlist becomes the first of several named lists.
      const read = tx.objectStore("watchlist").getAll();
      read.onsuccess = () => {
        const items = read.result as WatchlistItem[];
        if (items.length) {
          const list: Watchlist = { id: DEFAULT_LIST_ID, name: DEFAULT_LIST_NAME, position: 0, createdAt: new Date().toISOString(), items };
          tx.objectStore("lists").put(list);
        }
        db.deleteObjectStore("watchlist");
      };
    }
    // falls through
    case 3: {
      // v4: alerts watch a condition; flat { direction, threshold } price levels become { type: "price", … }.
      for (const [store, upgrade] of [["rules", upgradeRule], ["history", upgradeEvent]] as const) {
        const cursor = tx.objectStore(store).openCursor();
        cursor.onsuccess = () => {
          const c = cursor.result;
          if (!c) return;
          const next = upgrade(c.value);
          if (next !== c.value) c.update(next);
          c.continue();
        };
      }
    }
  }
}

function open(factory: IDBFactory): Promise<IDBPDatabase<Schema>> {
  const req = factory.open(DB_NAME, SCHEMA_VERSION);
  req.onupgradeneeded = (ev) => upgrade(req.result, ev.oldVersion, req.transaction!);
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

  const clearStores = async () => {
    const tx = db.transaction([...USER_STORES], "readwrite");
    await Promise.all(USER_STORES.map((name) => tx.objectStore(name).clear()));
    await tx.done;
  };

  return {
    persistent: true,
    onClose(listener) {
      closeListeners.add(listener);
      return () => void closeListeners.delete(listener);
    },
    async loadAll() {
      const [lists, rules, history, notes, settings] = await Promise.all([
        db.getAll("lists"),
        db.getAll("rules"),
        db.getAllFromIndex("history", "at"),
        db.getAll("notes"),
        db.get("settings", SETTINGS_KEY),
      ]);
      const s: Partial<SettingsRecord> = { ...settings };
      delete s.key;
      return { lists, rules, history: history.reverse(), notes, settings: s };
    },
    async saveList(list) {
      await db.put("lists", list);
    },
    async deleteList(id) {
      await db.delete("lists", id);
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
    async putNote(note) {
      await db.put("notes", note);
    },
    async deleteNote(id) {
      await db.delete("notes", id);
    },
    async putSettings(settings) {
      await db.put("settings", { ...settings, key: SETTINGS_KEY });
    },
    async cacheQuote(q) {
      await db.put("quoteCache", q);
    },
    loadQuoteCache: () => db.getAll("quoteCache"),
    async replaceAll(data) {
      // One transaction: a failed import leaves the old data untouched.
      const tx = db.transaction([...USER_STORES], "readwrite");
      await Promise.all(USER_STORES.map((name) => tx.objectStore(name).clear()));
      const newest = [...data.history].sort((a, b) => b.at.localeCompare(a.at)).slice(0, HISTORY_LIMIT);
      await Promise.all([
        ...data.lists.map((l) => tx.objectStore("lists").put(l)),
        ...data.rules.map((r) => tx.objectStore("rules").put(r)),
        ...newest.map((e) => tx.objectStore("history").put(e)),
        ...data.notes.map((n) => tx.objectStore("notes").put(n)),
        tx.objectStore("settings").put({ ...data.settings, key: SETTINGS_KEY }),
      ]);
      await tx.done;
    },
    clearUserData: clearStores,
  };
}
