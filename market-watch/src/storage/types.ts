import type { AlertEvent, AlertRule, Quote, WatchlistItem } from "@/domain/types";

export const HISTORY_LIMIT = 200;

export type UserData = { watchlist: WatchlistItem[]; rules: AlertRule[]; history: AlertEvent[] };

export interface Repository {
  readonly persistent: boolean;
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
