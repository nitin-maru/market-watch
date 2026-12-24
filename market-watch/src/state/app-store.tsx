"use client";

import { EMPTY_CONTEXT, type DayContext } from "@/alerts/conditions";
import { istDate } from "@/domain/time";
import { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { notificationFor, shouldNotify } from "@/alerts/notify";
import type { AlertEvent, Candle, IntradayPoint, Quote } from "@/domain/types";
import { createDemoProvider } from "@/feed/demo-provider";
import type { MarketStatus, QuoteProvider } from "@/feed/provider";
import { openRepository, type Repository } from "@/storage/repository";
import { createSession, type Session, type SessionState } from "./session";

/**
 * React bindings for the session (src/state/session.ts). Three separate
 * subscriptions keep re-renders small:
 *  - useAppStore(): watchlist, alerts, history, toasts and actions (changes on user actions and fired alerts)
 *  - useQuote(id): one instrument's latest price (changes on every tick for that instrument)
 *  - useNow(): a 1-second clock, so quotes can turn stale without new ticks
 */

type Clock = { get(): Date; subscribe(l: () => void): () => void };

/** One shared interval for every useNow() caller; runs only while someone is listening. */
function createClock(): Clock {
  // Epoch until the first browser tick: the clock must not be read during prerender.
  let current = new Date(0);
  const listeners = new Set<() => void>();
  let timer: ReturnType<typeof setInterval> | undefined;
  const tick = () => {
    current = new Date();
    listeners.forEach((l) => l());
  };
  return {
    get: () => current,
    subscribe(l) {
      listeners.add(l);
      if (!timer) {
        timer = setInterval(tick, 1000);
        queueMicrotask(tick);
      }
      return () => {
        listeners.delete(l);
        if (listeners.size === 0 && timer) {
          clearInterval(timer);
          timer = undefined;
        }
      };
    },
  };
}

type Ctx = { session: Session; clock: Clock };
const AppCtx = createContext<Ctx | null>(null);

function useCtx(): Ctx {
  const v = useContext(AppCtx);
  if (!v) throw new Error("Market Watch hooks must be used inside <AppStoreProvider>");
  return v;
}

const EPOCH = new Date(0);

const ACTIONS = [
  "add", "remove", "pin", "move", "setTags",
  "createList", "renameList", "deleteList", "selectList", "addSharedList",
  "saveRule", "deleteRule", "toggleRule", "rearm", "bookmarkRule",
  "setRulesEnabled", "deleteRules", "copyRule", "dismissToast",
  "saveNote", "setNotifications", "exportData", "importData", "resetAll",
  "saveScreen", "deleteScreen", "setMarketWatch",
] as const;

export type AppStore = SessionState & Pick<Session, (typeof ACTIONS)[number]> & { source: string };

export function useAppStore(): AppStore {
  const { session: s } = useCtx();
  const state = useSyncExternalStore(s.subscribe, s.getState, s.getState);
  const actions = Object.fromEntries(ACTIONS.map((k) => [k, s[k]])) as Pick<Session, (typeof ACTIONS)[number]>;
  return { ...state, ...actions, source: s.provider.source };
}

export function useQuote(instrumentId: string): Quote | undefined {
  const { quotes } = useCtx().session;
  return useSyncExternalStore(
    (l) => quotes.subscribe(instrumentId, l),
    () => quotes.get(instrumentId),
    () => undefined,
  );
}

const NO_QUOTES: Readonly<Record<string, Quote>> = {};

/** Every latest quote (re-renders on any tick: use only in views that show many instruments). */
export function useAllQuotes(): Readonly<Record<string, Quote>> {
  const { quotes } = useCtx().session;
  return useSyncExternalStore(quotes.subscribeAll, quotes.getAll, () => NO_QUOTES);
}

/** This session's prices for one instrument, refreshed with each of its quotes. */
export function useIntraday(instrumentId: string): IntradayPoint[] {
  const { provider } = useCtx().session;
  const q = useQuote(instrumentId);
  // The provider returns a new array on every call, so it is read once per quote rather than as a store snapshot.
  return useMemo(() => (q ? (provider.intraday?.(instrumentId) ?? []) : []), [provider, instrumentId, q]);
}

/** Completed daily candles for one instrument ([] when the source has none). */
export function useDailyHistory(instrumentId: string): Candle[] {
  const { provider } = useCtx().session;
  return useMemo(() => provider.dailyHistory?.(instrumentId) ?? [], [provider, instrumentId]);
}

/** Daily candles for several instruments at once (pass a stable array). */
export function useDailyHistories(instrumentIds: readonly string[]): Readonly<Record<string, Candle[]>> {
  const { provider } = useCtx().session;
  return useMemo(() => Object.fromEntries(instrumentIds.map((id) => [id, provider.dailyHistory?.(id) ?? []])), [provider, instrumentIds]);
}

/** Today's levels for an instrument's condition alerts (yesterday's high/low, averages, …). */
export function useDayContext(instrumentId: string): DayContext {
  const { session } = useCtx();
  const today = istDate(useNow());
  return useMemo(() => (today ? session.ctxFor(instrumentId) : EMPTY_CONTEXT), [session, instrumentId, today]);
}

export function useNow(): Date {
  const { clock } = useCtx();
  return useSyncExternalStore(clock.subscribe, clock.get, () => EPOCH);
}

export function useMarketStatus(): MarketStatus {
  const { session } = useCtx();
  return session.provider.marketStatus(useNow());
}

/** Best-effort browser notifications for fired alerts (the in-app popup is always shown). */
function notify(session: Session, events: AlertEvent[]) {
  const permission = typeof Notification === "undefined" ? "unsupported" : Notification.permission;
  if (!shouldNotify({ enabled: session.getState().notifications, permission, pageFocused: document.hasFocus() })) return;
  for (const e of events) {
    const n = notificationFor(e);
    try {
      new Notification(n.title, { body: n.body, tag: n.tag });
    } catch {
      // Some browsers (e.g. Android Chrome) only allow notifications from a service worker.
    }
  }
}

export function AppStoreProvider(props: { children: React.ReactNode; provider?: QuoteProvider; repository?: Repository }) {
  const [ctx] = useState<Ctx>(() => {
    const repo = props.repository;
    const session: Session = createSession({
      provider: props.provider ?? createDemoProvider(),
      openRepository: async () => repo ?? (await openRepository()),
      onEvents: (events) => notify(session, events),
    });
    return { session, clock: createClock() };
  });

  useEffect(() => {
    const { session } = ctx;
    void session.start();
    // Stop the feed while the tab is hidden.
    const onVis = () => (document.visibilityState === "hidden" ? session.provider.pause() : session.provider.resume());
    document.addEventListener("visibilitychange", onVis);
    onVis(); // the page may open in a background tab
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      session.stop();
    };
  }, [ctx]);

  return <AppCtx.Provider value={ctx}>{props.children}</AppCtx.Provider>;
}
