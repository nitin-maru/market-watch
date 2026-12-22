import type { AlertEvent, AlertRule, Quote, WatchlistItem } from "@/domain/types";

export const HISTORY_LIMIT = 200;

export type UserData = { watchlist: WatchlistItem[]; rules: AlertRule[]; history: AlertEvent[] };

export interface Repository {
  readonly persistent: boolean;
  /** Called if storage is closed under us (another tab opened a newer app version). Returns an unsubscribe. */
  onClose(listener: () => void): () => void;
  /** History is returned newest first. */
  loadAll(): Promise<UserData>;
  saveWatchlist(items: WatchlistItem[]): Promise<void>;
  putRule(rule: AlertRule): Promise<void>;
  deleteRule(id: string): Promise<void>;
  addEvent(e: AlertEvent): Promise<void>;
  cacheQuote(q: Quote): Promise<void>;
  loadQuoteCache(): Promise<Quote[]>;
  clearUserData(): Promise<void>;
}
