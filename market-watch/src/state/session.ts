import { applyRuleEdit, rearmRule, setRuleEnabled } from "@/alerts/rules";
import type { AlertEvent, AlertRule, Quote, WatchlistItem } from "@/domain/types";
import type { QuoteProvider } from "@/feed/provider";
import { loadUserState } from "@/storage/load";
import { HISTORY_LIMIT, type Repository } from "@/storage/types";
import { addItem, moveItem, removeItem, setPinned } from "@/watchlist/ordering";
import { processTick } from "./process-tick";
import { createQuoteStore, type QuoteStore } from "./quote-store";

const QUOTE_CACHE_MS = 10_000;
const TOAST_LIMIT = 5;

/** Everything the UI shows except prices. Replaced (never mutated) on each visible change. */
export type SessionState = {
  ready: boolean;
  persistent: boolean;
  /** Storage was closed by a newer version of the app in another tab. */
  needsReload: boolean;
  watchlist: WatchlistItem[];
  rules: AlertRule[];
  history: AlertEvent[];
  toasts: AlertEvent[];
};

export type Session = {
  readonly provider: QuoteProvider;
  /** Latest prices, kept apart from `getState()` so ticks only re-render what shows them. */
  readonly quotes: QuoteStore;
  getState(): SessionState;
  subscribe(listener: () => void): () => void;
  /** Load saved data (once), then follow the watchlist on the feed. Safe to call again after stop(). */
  start(): Promise<void>;
  stop(): void;
  add(instrumentId: string): void;
  remove(instrumentId: string): void;
  pin(instrumentId: string, pinned: boolean): void;
  move(instrumentId: string, delta: -1 | 1): void;
  saveRule(rule: AlertRule): void;
  deleteRule(id: string): void;
  toggleRule(id: string, enabled: boolean): void;
  rearm(id: string): void;
  bookmarkRule(id: string, bookmarked: boolean): void;
  dismissToast(id: string): void;
  resetAll(): Promise<void>;
};

type Options = {
  provider: QuoteProvider;
  openRepository: () => Promise<Repository>;
  now?: () => Date;
};

/**
 * The app's core, free of React: loads storage, follows the feed, evaluates
 * alerts and persists changes. React binds to it in `app-store.tsx`.
 */
export function createSession({ provider, openRepository, now = () => new Date() }: Options): Session {
  const quotes = createQuoteStore();
  const listeners = new Set<() => void>();
  let state: SessionState = { ready: false, persistent: true, needsReload: false, watchlist: [], rules: [], history: [], toasts: [] };

  // Rules change on every tick (baselines); only visible changes are published to `state`.
  let rules: AlertRule[] = [];
  let repo: Repository | undefined;
  let loading: Promise<void> | undefined;
  let running = false;
  let resetting = false;
  let feedKey = "";
  let unsubscribeFeed: (() => void) | undefined;
  const lastCached = new Map<string, number>();

  const setState = (patch: Partial<SessionState>) => {
    state = { ...state, ...patch };
    listeners.forEach((l) => l());
  };

  // Storage errors (e.g. after another tab closed the database) must not surface as unhandled rejections.
  const persist = (p: Promise<unknown> | undefined) => void p?.catch(() => {});

  /** User actions before loading finishes would be overwritten by it (or wipe saved data). */
  const canAct = () => state.ready && !resetting;

  const syncFeed = () => {
    const key = running ? [...new Set(state.watchlist.map((w) => w.instrumentId))].sort().join(",") : "";
    if (key === feedKey) return;
    unsubscribeFeed?.();
    unsubscribeFeed = undefined;
    feedKey = key;
    if (key) unsubscribeFeed = provider.subscribe(key.split(","), onQuote);
  };

  const onQuote = (q: Quote) => {
    if (!canAct() || !state.watchlist.some((w) => w.instrumentId === q.instrumentId)) return;
    const at = now();
    quotes.set(q);
    const out = processTick(rules, q, at);
    rules = out.rules;
    if (out.events.length) {
      for (const r of out.changed) if (r.firedAt) persist(repo?.putRule(r));
      for (const e of out.events) persist(repo?.addEvent(e));
      setState({
        rules,
        history: [...out.events, ...state.history].slice(0, HISTORY_LIMIT),
        toasts: [...out.events, ...state.toasts].slice(0, TOAST_LIMIT),
      });
    }
    const last = lastCached.get(q.instrumentId);
    if (last === undefined || at.getTime() - last >= QUOTE_CACHE_MS) {
      lastCached.set(q.instrumentId, at.getTime());
      persist(repo?.cacheQuote(q));
    }
  };

  const updateWatchlist = (fn: (l: WatchlistItem[]) => WatchlistItem[]) => {
    if (!canAct()) return;
    const next = fn(state.watchlist);
    if (next === state.watchlist) return;
    setState({ watchlist: next });
    persist(repo?.saveWatchlist(next));
    syncFeed();
  };

  const putRules = (next: AlertRule[], changed?: AlertRule) => {
    rules = next;
    setState({ rules });
    if (changed) persist(repo?.putRule(changed));
  };

  const updateRule = (id: string, fn: (r: AlertRule) => AlertRule) => {
    const cur = canAct() ? rules.find((r) => r.id === id) : undefined;
    if (!cur) return;
    const next = fn(cur);
    putRules(rules.map((r) => (r.id === id ? next : r)), next);
  };

  const load = async () => {
    const { repo: r, data, cached } = await loadUserState(openRepository);
    repo = r;
    r.onClose(() => setState({ needsReload: true }));
    // Baselines are not trusted across sessions: the first fresh tick re-establishes them.
    rules = data.rules.map((x) => ({ ...x, lastObserved: undefined }));
    quotes.setMany(cached);
    setState({ ready: true, persistent: r.persistent, watchlist: data.watchlist, rules, history: data.history });
  };

  return {
    provider,
    quotes,
    getState: () => state,
    subscribe(l) {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    async start() {
      running = true;
      loading ??= load();
      await loading;
      syncFeed();
    },
    stop() {
      running = false;
      syncFeed();
    },
    add: (id) => updateWatchlist((l) => addItem(l, id)),
    remove: (id) => updateWatchlist((l) => removeItem(l, id)),
    pin: (id, pinned) => updateWatchlist((l) => setPinned(l, id, pinned, now().toISOString())),
    move: (id, delta) => updateWatchlist((l) => moveItem(l, id, delta)),
    saveRule(rule) {
      if (!canAct()) return;
      const live = rules.find((r) => r.id === rule.id);
      // Edits apply to the live rule so a fire that happened while the editor was open is kept.
      const next = live ? applyRuleEdit(live, rule) : { ...rule, lastObserved: undefined };
      putRules(live ? rules.map((r) => (r.id === rule.id ? next : r)) : [...rules, next], next);
    },
    deleteRule(id) {
      if (!canAct()) return;
      putRules(rules.filter((r) => r.id !== id));
      persist(repo?.deleteRule(id));
    },
    toggleRule: (id, enabled) => updateRule(id, (r) => setRuleEnabled(r, enabled)),
    rearm: (id) => updateRule(id, rearmRule),
    bookmarkRule: (id, bookmarked) => updateRule(id, (r) => ({ ...r, bookmarked })),
    dismissToast: (id) => setState({ toasts: state.toasts.filter((t) => t.id !== id) }),
    async resetAll() {
      if (!canAct()) return;
      // Clear in memory first, so nothing that arrives while storage is clearing can write old data back.
      resetting = true;
      rules = [];
      setState({ watchlist: [], rules, history: [], toasts: [] });
      syncFeed();
      quotes.clear();
      lastCached.clear();
      try {
        await repo?.clearUserData();
      } finally {
        resetting = false;
      }
    },
  };
}
