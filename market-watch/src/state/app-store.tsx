"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { applyRuleEdit, rearmRule, setRuleEnabled } from "@/alerts/rules";
import type { AlertEvent, AlertRule, Quote, WatchlistItem } from "@/domain/types";
import { createDemoProvider } from "@/feed/demo-provider";
import type { MarketStatus, QuoteProvider } from "@/feed/provider";
import { loadUserState } from "@/storage/load";
import { openRepository, type Repository } from "@/storage/repository";
import { HISTORY_LIMIT } from "@/storage/types";
import { addItem, moveItem, removeItem, setPinned } from "@/watchlist/ordering";
import { processTick } from "./process-tick";

const QUOTE_CACHE_MS = 10_000;
const TOAST_LIMIT = 5;

export type AppStore = {
  ready: boolean;
  persistent: boolean;
  watchlist: WatchlistItem[];
  quotes: Record<string, Quote>;
  rules: AlertRule[];
  history: AlertEvent[];
  toasts: AlertEvent[];
  dismissToast(id: string): void;
  now: Date;
  marketStatus: MarketStatus;
  source: string;
  add(id: string): void;
  remove(id: string): void;
  pin(id: string, pinned: boolean): void;
  move(id: string, delta: -1 | 1): void;
  saveRule(r: AlertRule): void;
  deleteRule(id: string): void;
  toggleRule(id: string, enabled: boolean): void;
  rearm(id: string): void;
  bookmarkRule(id: string, bookmarked: boolean): void;
  resetAll(): Promise<void>;
};

const Ctx = createContext<AppStore | null>(null);

export function useAppStore(): AppStore {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAppStore must be used inside <AppStoreProvider>");
  return v;
}

export function AppStoreProvider(props: { children: React.ReactNode; provider?: QuoteProvider; repository?: Repository }) {
  const provider = useMemo(() => props.provider ?? createDemoProvider(), [props.provider]);
  const repoRef = useRef<Repository | null>(props.repository ?? null);

  const [ready, setReady] = useState(false);
  const [persistent, setPersistent] = useState(true);
  const [watchlist, setWatchlist] = useState<WatchlistItem[]>([]);
  const [quotes, setQuotes] = useState<Record<string, Quote>>({});
  const [rules, setRulesState] = useState<AlertRule[]>([]);
  const [history, setHistory] = useState<AlertEvent[]>([]);
  const [toasts, setToasts] = useState<AlertEvent[]>([]);
  // Read the clock only in the browser (effects never run during prerender).
  const [now, setNow] = useState(() => new Date(0));

  // Rules are read synchronously by the tick handler, so keep the latest in a ref.
  const rulesRef = useRef<AlertRule[]>([]);
  const setRules = useCallback((next: AlertRule[]) => {
    rulesRef.current = next;
    setRulesState(next);
  }, []);
  const lastCached = useRef(new Map<string, number>());
  // User actions before the initial load would be overwritten by it (or wipe saved data), so ignore them.
  const readyRef = useRef(false);

  // Load persisted data once.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const injected = repoRef.current;
      const { repo, data, cached } = await loadUserState(async () => injected ?? (await openRepository()));
      if (cancelled) return;
      repoRef.current = repo;
      readyRef.current = true;
      setPersistent(repo.persistent);
      setWatchlist(data.watchlist);
      // Baselines are not trusted across sessions: the first fresh tick re-establishes them.
      setRules(data.rules.map((r) => ({ ...r, lastObserved: undefined })));
      setHistory(data.history);
      setQuotes(Object.fromEntries(cached.map((q) => [q.instrumentId, q])));
      setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [setRules]);

  const onQuote = useCallback(
    (q: Quote) => {
      const at = new Date();
      setQuotes((prev) => ({ ...prev, [q.instrumentId]: q }));
      const out = processTick(rulesRef.current, q, at);
      if (out.changed.length) setRules(out.rules);
      const repo = repoRef.current;
      if (out.events.length) {
        // Persist fired rules and events; baseline-only updates stay in memory.
        for (const r of out.changed) if (r.firedAt) void repo?.putRule(r);
        for (const e of out.events) void repo?.addEvent(e);
        setHistory((h) => [...out.events, ...h].slice(0, HISTORY_LIMIT));
        setToasts((t) => [...out.events, ...t].slice(0, TOAST_LIMIT));
      }
      const last = lastCached.current.get(q.instrumentId) ?? 0;
      if (at.getTime() - last >= QUOTE_CACHE_MS) {
        lastCached.current.set(q.instrumentId, at.getTime());
        void repo?.cacheQuote(q);
      }
    },
    [setRules],
  );

  // Subscribe to the feed for the current set of watched instruments.
  const watchedKey = useMemo(() => watchlist.map((w) => w.instrumentId).sort().join(","), [watchlist]);
  useEffect(() => {
    if (!ready || !watchedKey) return;
    return provider.subscribe(watchedKey.split(","), onQuote);
  }, [ready, watchedKey, provider, onQuote]);

  // Clock so quotes turn stale without new ticks.
  useEffect(() => {
    const tickClock = () => setNow(new Date());
    tickClock();
    const id = setInterval(tickClock, 1000);
    return () => clearInterval(id);
  }, []);

  // Stop the demo feed while the tab is hidden.
  useEffect(() => {
    const onVis = () => (document.visibilityState === "hidden" ? provider.pause() : provider.resume());
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [provider]);

  const updateWatchlist = useCallback((fn: (l: WatchlistItem[]) => WatchlistItem[]) => {
    if (!readyRef.current) return;
    setWatchlist((prev) => {
      const next = fn(prev);
      if (next !== prev) void repoRef.current?.saveWatchlist(next);
      return next;
    });
  }, []);

  const updateRule = useCallback(
    (id: string, fn: (r: AlertRule) => AlertRule) => {
      const cur = readyRef.current ? rulesRef.current.find((r) => r.id === id) : undefined;
      if (!cur) return;
      const next = fn(cur);
      setRules(rulesRef.current.map((r) => (r.id === id ? next : r)));
      void repoRef.current?.putRule(next);
    },
    [setRules],
  );

  const store: AppStore = {
    ready,
    persistent,
    watchlist,
    quotes,
    rules,
    history,
    toasts,
    now,
    marketStatus: provider.marketStatus(now),
    source: provider.source,
    dismissToast: (id) => setToasts((t) => t.filter((x) => x.id !== id)),
    add: (id) => updateWatchlist((l) => addItem(l, id)),
    remove: (id) => updateWatchlist((l) => removeItem(l, id)),
    pin: (id, pinned) => updateWatchlist((l) => setPinned(l, id, pinned, new Date().toISOString())),
    move: (id, delta) => updateWatchlist((l) => moveItem(l, id, delta)),
    saveRule: (rule) => {
      if (!readyRef.current) return;
      const live = rulesRef.current.find((r) => r.id === rule.id);
      // Edits apply to the live rule so a fire that happened while the editor was open is kept.
      const next = live ? applyRuleEdit(live, rule) : { ...rule, lastObserved: undefined };
      setRules(live ? rulesRef.current.map((r) => (r.id === rule.id ? next : r)) : [...rulesRef.current, next]);
      void repoRef.current?.putRule(next);
    },
    deleteRule: (id) => {
      if (!readyRef.current) return;
      setRules(rulesRef.current.filter((r) => r.id !== id));
      void repoRef.current?.deleteRule(id);
    },
    toggleRule: (id, enabled) => updateRule(id, (r) => setRuleEnabled(r, enabled)),
    rearm: (id) => updateRule(id, rearmRule),
    bookmarkRule: (id, bookmarked) => updateRule(id, (r) => ({ ...r, bookmarked })),
    resetAll: async () => {
      await repoRef.current?.clearUserData();
      setWatchlist([]);
      setRules([]);
      setHistory([]);
      setToasts([]);
      setQuotes({});
      lastCached.current.clear();
    },
  };

  return <Ctx.Provider value={store}>{props.children}</Ctx.Provider>;
}
