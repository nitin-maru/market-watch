import type { SavedScreen } from "@/research/screener";
import type { AlertEvent, AlertRule, Quote, Watchlist } from "@/domain/types";
import type { Note } from "@/notes/note";

export const HISTORY_LIMIT = 200;

/** Small app preferences, stored as one record. */
export type Settings = { activeListId?: string; notifications?: boolean; savedScreens?: SavedScreen[] };

export type UserData = { lists: Watchlist[]; rules: AlertRule[]; history: AlertEvent[]; notes: Note[]; settings: Settings };

export interface Repository {
  readonly persistent: boolean;
  /** Called if storage is closed under us (another tab opened a newer app version). Returns an unsubscribe. */
  onClose(listener: () => void): () => void;
  /** History is returned newest first. */
  loadAll(): Promise<UserData>;
  saveList(list: Watchlist): Promise<void>;
  deleteList(id: string): Promise<void>;
  putRule(rule: AlertRule): Promise<void>;
  deleteRule(id: string): Promise<void>;
  addEvent(e: AlertEvent): Promise<void>;
  putNote(note: Note): Promise<void>;
  deleteNote(id: string): Promise<void>;
  putSettings(settings: Settings): Promise<void>;
  cacheQuote(q: Quote): Promise<void>;
  loadQuoteCache(): Promise<Quote[]>;
  /** Swap all user data for `data` in one step (restoring a backup). The quote cache is cleared. */
  replaceAll(data: UserData): Promise<void>;
  clearUserData(): Promise<void>;
}
