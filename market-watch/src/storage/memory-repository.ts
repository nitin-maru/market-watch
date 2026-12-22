import type { AlertEvent, AlertRule, Quote, Watchlist } from "@/domain/types";
import type { Note } from "@/notes/note";
import { HISTORY_LIMIT, type Repository, type Settings } from "./types";

/** Non-persistent fallback when the browser blocks IndexedDB. Same behaviour, lost on reload. */
export function createMemoryRepository(): Repository {
  const lists = new Map<string, Watchlist>();
  const rules = new Map<string, AlertRule>();
  const notes = new Map<string, Note>();
  const quotes = new Map<string, Quote>();
  let history: AlertEvent[] = [];
  let settings: Settings = {};

  const clear = () => {
    lists.clear();
    rules.clear();
    notes.clear();
    quotes.clear();
    history = [];
    settings = {};
  };

  return {
    persistent: false,
    onClose: () => () => {},
    loadAll: async () => ({ lists: [...lists.values()], rules: [...rules.values()], history: [...history], notes: [...notes.values()], settings: { ...settings } }),
    saveList: async (l) => void lists.set(l.id, l),
    deleteList: async (id) => void lists.delete(id),
    putRule: async (r) => void rules.set(r.id, r),
    deleteRule: async (id) => void rules.delete(id),
    addEvent: async (e) => {
      history = [e, ...history].sort((a, b) => b.at.localeCompare(a.at)).slice(0, HISTORY_LIMIT);
    },
    putNote: async (n) => void notes.set(n.id, n),
    deleteNote: async (id) => void notes.delete(id),
    putSettings: async (s) => void (settings = { ...s }),
    cacheQuote: async (q) => void quotes.set(q.instrumentId, q),
    loadQuoteCache: async () => [...quotes.values()],
    replaceAll: async (data) => {
      clear();
      data.lists.forEach((l) => lists.set(l.id, l));
      data.rules.forEach((r) => rules.set(r.id, r));
      data.notes.forEach((n) => notes.set(n.id, n));
      history = [...data.history].sort((a, b) => b.at.localeCompare(a.at)).slice(0, HISTORY_LIMIT);
      settings = { ...data.settings };
    },
    clearUserData: async () => clear(),
  };
}
