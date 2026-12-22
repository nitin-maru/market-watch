import type { AlertEvent, AlertRule, Quote, WatchlistItem } from "@/domain/types";
import { HISTORY_LIMIT, type Repository } from "./types";

export function createMemoryRepository(): Repository {
  let watchlist: WatchlistItem[] = [];
  const rules = new Map<string, AlertRule>();
  let history: AlertEvent[] = [];
  const quotes = new Map<string, Quote>();
  return {
    persistent: false,
    onClose: () => () => {},
    loadAll: async () => ({ watchlist: [...watchlist], rules: [...rules.values()], history: [...history] }),
    saveWatchlist: async (items) => void (watchlist = [...items]),
    putRule: async (r) => void rules.set(r.id, r),
    deleteRule: async (id) => void rules.delete(id),
    addEvent: async (e) => {
      history = [e, ...history].sort((a, b) => b.at.localeCompare(a.at)).slice(0, HISTORY_LIMIT);
    },
    cacheQuote: async (q) => void quotes.set(q.instrumentId, q),
    loadQuoteCache: async () => [...quotes.values()],
    clearUserData: async () => {
      watchlist = [];
      rules.clear();
      history = [];
      quotes.clear();
    },
  };
}
