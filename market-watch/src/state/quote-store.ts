import type { Quote } from "@/domain/types";

type Listener = () => void;

/**
 * Latest quote per instrument, with per-instrument subscriptions so a price tick
 * re-renders only the components that show that instrument (useSyncExternalStore).
 */
export type QuoteStore = {
  get(instrumentId: string): Quote | undefined;
  /** Snapshot of every quote; the same object until something changes. */
  getAll(): Readonly<Record<string, Quote>>;
  set(q: Quote): void;
  setMany(qs: Quote[]): void;
  clear(): void;
  subscribe(instrumentId: string, listener: Listener): () => void;
  subscribeAll(listener: Listener): () => void;
};

export function createQuoteStore(): QuoteStore {
  let all: Record<string, Quote> = {};
  const byId = new Map<string, Set<Listener>>();
  const anyListeners = new Set<Listener>();

  const notify = (ids: Iterable<string>) => {
    for (const id of ids) byId.get(id)?.forEach((l) => l());
    anyListeners.forEach((l) => l());
  };

  return {
    get: (id) => all[id],
    getAll: () => all,
    set(q) {
      all = { ...all, [q.instrumentId]: q };
      notify([q.instrumentId]);
    },
    setMany(qs) {
      if (qs.length === 0) return;
      all = { ...all, ...Object.fromEntries(qs.map((q) => [q.instrumentId, q])) };
      notify(new Set(qs.map((q) => q.instrumentId)));
    },
    clear() {
      const ids = Object.keys(all);
      all = {};
      notify(ids);
    },
    subscribe(id, l) {
      let set = byId.get(id);
      if (!set) byId.set(id, (set = new Set()));
      set.add(l);
      return () => void set.delete(l);
    },
    subscribeAll(l) {
      anyListeners.add(l);
      return () => void anyListeners.delete(l);
    },
  };
}
