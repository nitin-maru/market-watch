import { test, expect } from "bun:test";
import { createSession } from "./session";
import { createMemoryRepository } from "@/storage/memory-repository";
import type { Repository } from "@/storage/types";
import type { QuoteProvider } from "@/feed/provider";
import type { AlertRule, Quote } from "@/domain/types";

const T0 = Date.parse("2026-12-22T05:00:00.000Z");

/** A provider whose quotes are pushed by the test. */
function fakeProvider() {
  let onQuote: ((q: Quote) => void) | undefined;
  const p = {
    ids: [] as string[],
    subscriptions: [] as string[][],
    active: false,
    source: "Test feed",
    subscribe(ids: string[], cb: (q: Quote) => void) {
      p.ids = ids;
      p.subscriptions.push(ids);
      p.active = true;
      onQuote = cb;
      return () => void (p.active = false);
    },
    marketStatus: () => ({ state: "open" as const, label: "Test" }),
    pause() {},
    resume() {},
    /** Deliver a quote even after unsubscribe, like a late network message. */
    emit: (q: Quote) => onQuote?.(q),
  };
  return p;
}

function clock() {
  let t = T0;
  return { now: () => new Date(t), advance: (ms: number) => void (t += ms) };
}

function quoteAt(c: ReturnType<typeof clock>) {
  return (id: string, price: number): Quote => {
    const ts = c.now().toISOString();
    return { instrumentId: id, price, prevClose: 100, currency: "INR", source: "Test feed", feedMode: "demo", exchangeTimestamp: ts, receivedAt: ts };
  };
}

const rule = (over: Partial<AlertRule> = {}): AlertRule => ({
  id: "r1", instrumentId: "NSE:TCS", kind: "target", direction: "above", threshold: 105, enabled: true, bookmarked: false, createdAt: new Date(T0).toISOString(), ...over,
});

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => (resolve = r));
  return { promise, resolve };
}

async function setup(repo: Repository = createMemoryRepository()) {
  const provider = fakeProvider();
  const c = clock();
  const s = createSession({ provider: provider as QuoteProvider, openRepository: async () => repo, now: c.now });
  await s.start();
  return { s, provider, repo, c, q: quoteAt(c) };
}

test("start loads saved data and drops stale baselines", async () => {
  const repo = createMemoryRepository();
  await repo.saveWatchlist([{ instrumentId: "NSE:TCS", pinned: false, position: 0 }]);
  await repo.putRule(rule({ lastObserved: { price: 1, at: "x" } }));
  const { s, provider } = await setup(repo);
  const st = s.getState();
  expect(st.ready).toBe(true);
  expect(st.persistent).toBe(false);
  expect(st.watchlist.map((w) => w.instrumentId)).toEqual(["NSE:TCS"]);
  expect(st.rules[0].lastObserved).toBeUndefined();
  expect(provider.ids).toEqual(["NSE:TCS"]);
});

test("actions before loading finishes are ignored", async () => {
  const repo = createMemoryRepository();
  await repo.saveWatchlist([{ instrumentId: "NSE:INFY", pinned: false, position: 0 }]);
  const gate = deferred();
  const slow: Repository = { ...repo, loadAll: async () => (await gate.promise, repo.loadAll()) };
  const provider = fakeProvider();
  const s = createSession({ provider: provider as QuoteProvider, openRepository: async () => slow, now: clock().now });
  const started = s.start();
  s.add("NSE:TCS");
  s.saveRule(rule());
  gate.resolve();
  await started;
  expect(s.getState().watchlist.map((w) => w.instrumentId)).toEqual(["NSE:INFY"]);
  expect(s.getState().rules).toEqual([]);
  expect((await repo.loadAll()).watchlist.map((w) => w.instrumentId)).toEqual(["NSE:INFY"]);
  expect(provider.subscriptions).toEqual([["NSE:INFY"]]); // the dropped add never reached the feed
});

test("add and remove persist and keep the feed subscription in step", async () => {
  const { s, provider, repo } = await setup();
  s.add("NSE:TCS");
  s.add("NSE:INFY");
  expect(provider.ids.sort()).toEqual(["NSE:INFY", "NSE:TCS"]);
  s.remove("NSE:TCS");
  expect(provider.ids).toEqual(["NSE:INFY"]);
  await Promise.resolve();
  expect((await repo.loadAll()).watchlist.map((w) => w.instrumentId)).toEqual(["NSE:INFY"]);
  s.remove("NSE:INFY");
  expect(provider.active).toBe(false);
});

test("quotes go to the quote store, not the session state", async () => {
  const { s, provider, q } = await setup();
  s.add("NSE:TCS");
  const before = s.getState();
  provider.emit(q("NSE:TCS", 101));
  expect(s.quotes.get("NSE:TCS")?.price).toBe(101);
  expect(s.getState()).toBe(before);
});

test("a crossing fires once: toast, history, and a persisted fired rule", async () => {
  const { s, provider, repo, q } = await setup();
  s.add("NSE:TCS");
  s.saveRule(rule());
  let emits = 0;
  s.subscribe(() => emits++);
  provider.emit(q("NSE:TCS", 100)); // baseline only
  expect(emits).toBe(0);
  provider.emit(q("NSE:TCS", 106));
  provider.emit(q("NSE:TCS", 107));
  const st = s.getState();
  expect(st.history.length).toBe(1);
  expect(st.toasts.length).toBe(1);
  expect(st.rules[0].firedAt).toBeDefined();
  expect((await repo.loadAll()).rules[0].firedAt).toBeDefined();
  expect((await repo.loadAll()).history.length).toBe(1);
  s.dismissToast(st.toasts[0].id);
  expect(s.getState().toasts).toEqual([]);
});

test("editing a rule that fired while the editor was open keeps it fired", async () => {
  const { s, provider, q } = await setup();
  s.add("NSE:TCS");
  const opened = rule();
  s.saveRule(opened);
  provider.emit(q("NSE:TCS", 100));
  provider.emit(q("NSE:TCS", 106));
  s.saveRule({ ...opened, bookmarked: true }); // same level, stale copy from the editor
  expect(s.getState().rules[0].firedAt).toBeDefined();
});

test("pause, re-arm, bookmark and delete update state and storage", async () => {
  const { s, repo } = await setup();
  s.saveRule(rule({ firedAt: "x" }));
  s.toggleRule("r1", false);
  expect(s.getState().rules[0].enabled).toBe(false);
  s.rearm("r1");
  expect(s.getState().rules[0].firedAt).toBeUndefined();
  s.bookmarkRule("r1", true);
  expect((await repo.loadAll()).rules[0].bookmarked).toBe(true);
  s.deleteRule("r1");
  expect(s.getState().rules).toEqual([]);
  expect((await repo.loadAll()).rules).toEqual([]);
});

test("a quote arriving during reset cannot bring back a deleted alert", async () => {
  const repo = createMemoryRepository();
  const gate = deferred();
  // Like IndexedDB: the clear is queued at once, so a later write lands after it; it just reports late.
  const slowClear: Repository = { ...repo, clearUserData: () => repo.clearUserData().then(() => gate.promise) };
  const { s, provider, q } = await setup(slowClear);
  s.add("NSE:TCS");
  s.saveRule(rule());
  provider.emit(q("NSE:TCS", 100));
  const resetting = s.resetAll();
  provider.emit(q("NSE:TCS", 106)); // late delivery mid-reset
  gate.resolve();
  await resetting;
  await Promise.resolve();
  expect(s.getState().rules).toEqual([]);
  expect(s.getState().history).toEqual([]);
  expect(s.quotes.getAll()).toEqual({});
  expect(await repo.loadAll()).toEqual({ watchlist: [], rules: [], history: [] });
});

test("quote cache writes are throttled to one per instrument per 10 seconds", async () => {
  const repo = createMemoryRepository();
  const writes: number[] = [];
  const counting: Repository = { ...repo, cacheQuote: async (x) => void writes.push(x.price) };
  const { s, provider, q, c } = await setup(counting);
  s.add("NSE:TCS");
  provider.emit(q("NSE:TCS", 101));
  c.advance(5_000);
  provider.emit(q("NSE:TCS", 102));
  c.advance(5_000);
  provider.emit(q("NSE:TCS", 103));
  expect(writes).toEqual([101, 103]);
});

test("storage closed by a newer tab asks for a reload", async () => {
  const repo = createMemoryRepository();
  let close!: () => void;
  const closable: Repository = { ...repo, onClose: (l) => ((close = l), () => {}) };
  const { s } = await setup(closable);
  expect(s.getState().needsReload).toBe(false);
  close();
  expect(s.getState().needsReload).toBe(true);
});

test("a storage failure on load still starts, unsaved", async () => {
  const s = createSession({ provider: fakeProvider() as QuoteProvider, openRepository: async () => { throw new Error("blocked"); }, now: clock().now });
  await s.start();
  expect(s.getState().ready).toBe(true);
  expect(s.getState().persistent).toBe(false);
});
