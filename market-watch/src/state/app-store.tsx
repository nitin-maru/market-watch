"use client";

import { createContext, useContext, useEffect, useState, useSyncExternalStore } from "react";
import type { Quote } from "@/domain/types";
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

export type AppStore = SessionState &
  Pick<Session, "add" | "remove" | "pin" | "move" | "saveRule" | "deleteRule" | "toggleRule" | "rearm" | "bookmarkRule" | "dismissToast" | "resetAll"> & {
    source: string;
  };

export function useAppStore(): AppStore {
  const { session: s } = useCtx();
  const state = useSyncExternalStore(s.subscribe, s.getState, s.getState);
  return {
    ...state,
    source: s.provider.source,
    add: s.add,
    remove: s.remove,
    pin: s.pin,
    move: s.move,
    saveRule: s.saveRule,
    deleteRule: s.deleteRule,
    toggleRule: s.toggleRule,
    rearm: s.rearm,
    bookmarkRule: s.bookmarkRule,
    dismissToast: s.dismissToast,
    resetAll: s.resetAll,
  };
}

export function useQuote(instrumentId: string): Quote | undefined {
  const { quotes } = useCtx().session;
  return useSyncExternalStore(
    (l) => quotes.subscribe(instrumentId, l),
    () => quotes.get(instrumentId),
    () => undefined,
  );
}

export function useNow(): Date {
  const { clock } = useCtx();
  return useSyncExternalStore(clock.subscribe, clock.get, () => EPOCH);
}

export function useMarketStatus(): MarketStatus {
  const { session } = useCtx();
  return session.provider.marketStatus(useNow());
}

export function AppStoreProvider(props: { children: React.ReactNode; provider?: QuoteProvider; repository?: Repository }) {
  const [ctx] = useState<Ctx>(() => {
    const repo = props.repository;
    return {
      session: createSession({
        provider: props.provider ?? createDemoProvider(),
        openRepository: async () => repo ?? (await openRepository()),
      }),
      clock: createClock(),
    };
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
