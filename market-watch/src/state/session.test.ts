import { test, expect } from "bun:test";
import { createSession } from "./session";
import { createMemoryRepository } from "@/storage/memory-repository";
import type { Repository, UserData } from "@/storage/types";
import type { QuoteProvider } from "@/feed/provider";
import type { AlertEvent, AlertRule, Candle, Quote, Watchlist } from "@/domain/types";
import type { NoteDoc } from "@/notes/note";

const T0 = Date.parse("2026-12-22T05:00:00.000Z");
const ISO = new Date(T0).toISOString();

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
    historyCalls: [] as string[],
    /** 60 completed days closing at 100, so every average is 100 paise. */
    dailyHistory(id: string): Candle[] {
      p.historyCalls.push(id);
      return Array.from({ length: 60 }, (_, i) => ({ date: new Date(Date.UTC(2026, 9, 1 + i)).toISOString().slice(0, 10), open: 100, high: 101, low: 99, close: 100, volume: 1000 }));
    },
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
  id: "r1", instrumentId: "NSE:TCS", kind: "target", condition: { type: "price", direction: "above", threshold: 105 }, enabled: true, bookmarked: false, createdAt: ISO, ...over,
});
const list = (id: string, name: string, ids: string[], position = 0): Watchlist => ({
  id, name, position, createdAt: ISO, items: ids.map((instrumentId, i) => ({ instrumentId, pinned: false, position: i })),
});
const noteDoc = (text: string): NoteDoc => ({ type: "doc", content: [{ type: "paragraph", content: text ? [{ type: "text", text }] : [] }] });

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => (resolve = r));
  return { promise, resolve };
}

async function setup(repo: Repository = createMemoryRepository(), onEvents?: (e: AlertEvent[]) => void) {
  const provider = fakeProvider();
  const c = clock();
  let n = 0;
  const s = createSession({ provider: provider as QuoteProvider, openRepository: async () => repo, now: c.now, newId: () => `id${++n}`, onEvents });
  await s.start();
  return { s, provider, repo, c, q: quoteAt(c) };
}

const ids = (s: { getState(): { watchlist: { instrumentId: string }[] } }) => s.getState().watchlist.map((w) => w.instrumentId);

// --- loading -------------------------------------------------------------

test("start loads saved data, drops stale baselines and restores the active list", async () => {
  const repo = createMemoryRepository();
  await repo.saveList(list("a", "Main", ["NSE:TCS"]));
  await repo.saveList(list("b", "Banks", ["NSE:HDFCBANK"], 1));
  await repo.putSettings({ activeListId: "b" });
  await repo.putRule(rule({ lastObserved: { diff: 1, at: "x" } }));
  const { s, provider } = await setup(repo);
  const st = s.getState();
  expect(st.ready).toBe(true);
  expect(st.persistent).toBe(false);
  expect(st.activeListId).toBe("b");
  expect(ids(s)).toEqual(["NSE:HDFCBANK"]);
  expect(st.rules[0].lastObserved).toBeUndefined();
  expect(provider.ids).toEqual(["NSE:HDFCBANK", "NSE:TCS"]); // every list is followed, so every alert works
});

test("a first start creates and saves the default list", async () => {
  const { s, repo } = await setup();
  expect(s.getState().lists.map((l) => [l.id, l.name])).toEqual([["default", "My watchlist"]]);
  expect((await repo.loadAll()).lists.map((l) => l.id)).toEqual(["default"]);
});

test("an unknown saved active list falls back to the first list", async () => {
  const repo = createMemoryRepository();
  await repo.saveList(list("a", "Main", []));
  await repo.putSettings({ activeListId: "gone" });
  const { s } = await setup(repo);
  expect(s.getState().activeListId).toBe("a");
});

test("actions before loading finishes are ignored", async () => {
  const repo = createMemoryRepository();
  await repo.saveList(list("default", "My watchlist", ["NSE:INFY"]));
  const gate = deferred();
  const slow: Repository = { ...repo, loadAll: async () => (await gate.promise, repo.loadAll()) };
  const provider = fakeProvider();
  const s = createSession({ provider: provider as QuoteProvider, openRepository: async () => slow, now: clock().now });
  const started = s.start();
  s.add("NSE:TCS");
  s.saveRule(rule());
  gate.resolve();
  await started;
  expect(ids(s)).toEqual(["NSE:INFY"]);
  expect(s.getState().rules).toEqual([]);
  expect((await repo.loadAll()).lists[0].items.map((w) => w.instrumentId)).toEqual(["NSE:INFY"]);
  expect(provider.subscriptions).toEqual([["NSE:INFY"]]); // the dropped add never reached the feed
});

test("a storage failure on load still starts, unsaved, with a default list", async () => {
  const s = createSession({ provider: fakeProvider() as QuoteProvider, openRepository: async () => { throw new Error("blocked"); }, now: clock().now });
  await s.start();
  expect(s.getState().ready).toBe(true);
  expect(s.getState().persistent).toBe(false);
  expect(s.getState().lists.length).toBe(1);
});

// --- watchlist and lists -------------------------------------------------

test("add and remove change the active list, persist it and keep the feed in step", async () => {
  const { s, provider, repo } = await setup();
  s.add("NSE:TCS");
  s.add("NSE:INFY");
  expect(provider.ids).toEqual(["NSE:INFY", "NSE:TCS"]);
  s.remove("NSE:TCS");
  expect(provider.ids).toEqual(["NSE:INFY"]);
  expect((await repo.loadAll()).lists[0].items.map((w) => w.instrumentId)).toEqual(["NSE:INFY"]);
  s.remove("NSE:INFY");
  expect(provider.active).toBe(false);
});

test("createList adds a list, selects it, and new instruments go there", async () => {
  const { s, repo, provider } = await setup();
  s.add("NSE:TCS");
  expect(s.createList("Banks")).toEqual({ ok: true });
  expect(s.getState().activeListId).toBe("id1");
  expect(ids(s)).toEqual([]);
  s.add("NSE:HDFCBANK");
  expect(provider.ids).toEqual(["NSE:HDFCBANK", "NSE:TCS"]);
  const saved = await repo.loadAll();
  expect(saved.lists.map((l) => l.name).sort()).toEqual(["Banks", "My watchlist"]);
  expect(saved.settings.activeListId).toBe("id1");
  expect(s.createList("banks")).toEqual({ ok: false, error: "You already have a list with that name." });
});

test("selectList switches lists and remembers the choice", async () => {
  const { s, repo } = await setup();
  s.add("NSE:TCS");
  s.createList("Banks");
  s.selectList("default");
  expect(ids(s)).toEqual(["NSE:TCS"]);
  expect((await repo.loadAll()).settings.activeListId).toBe("default");
});

test("renameList and deleteList persist; deleting the active list selects the first; the last list stays", async () => {
  const { s, repo } = await setup();
  s.createList("Banks");
  expect(s.renameList("id1", "PSU banks")).toEqual({ ok: true });
  expect(s.renameList("id1", "")).toEqual({ ok: false, error: "Give the list a name." });
  expect(s.deleteList("id1")).toEqual({ ok: true });
  expect(s.getState().activeListId).toBe("default");
  expect((await repo.loadAll()).lists.map((l) => l.id)).toEqual(["default"]);
  expect(s.deleteList("default")).toEqual({ ok: false, error: "You need at least one list." });
});

test("alerts keep firing for an instrument that is only in another list", async () => {
  const { s, provider, q } = await setup();
  s.add("NSE:TCS");
  s.saveRule(rule());
  s.createList("Banks");
  provider.emit(q("NSE:TCS", 100));
  provider.emit(q("NSE:TCS", 106));
  expect(s.getState().history.length).toBe(1);
});

test("setTags tags an item in the active list and persists", async () => {
  const { s, repo } = await setup();
  s.add("NSE:TCS");
  s.setTags("NSE:TCS", ["IT"]);
  expect(s.getState().watchlist[0].tags).toEqual(["IT"]);
  expect((await repo.loadAll()).lists[0].items[0].tags).toEqual(["IT"]);
});

// --- quotes and alerts ---------------------------------------------------

test("quotes go to the quote store, not the session state", async () => {
  const { s, provider, q } = await setup();
  s.add("NSE:TCS");
  const before = s.getState();
  provider.emit(q("NSE:TCS", 101));
  expect(s.quotes.get("NSE:TCS")?.price).toBe(101);
  expect(s.getState()).toBe(before);
});

test("a crossing fires once: toast, history, persisted fired rule, and onEvents", async () => {
  const fired: AlertEvent[][] = [];
  const { s, provider, repo, q } = await setup(createMemoryRepository(), (e) => fired.push(e));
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
  expect(fired.length).toBe(1);
  expect(fired[0][0].price).toBe(106);
  expect(st.rules[0].firedAt).toBeDefined();
  expect((await repo.loadAll()).rules[0].firedAt).toBeDefined();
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
  s.saveRule({ ...opened, bookmarked: true });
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

// --- notes and settings --------------------------------------------------

test("saveNote stores a note; saving an empty note deletes it", async () => {
  const { s, repo, c } = await setup();
  c.advance(1000);
  s.saveNote("instrument:NSE:TCS", noteDoc("Watch results"));
  expect(s.getState().notes["instrument:NSE:TCS"].updatedAt).toBe(new Date(T0 + 1000).toISOString());
  expect((await repo.loadAll()).notes.length).toBe(1);
  s.saveNote("instrument:NSE:TCS", noteDoc(""));
  expect(s.getState().notes["instrument:NSE:TCS"]).toBeUndefined();
  expect((await repo.loadAll()).notes).toEqual([]);
});

test("deleting a rule also deletes its note", async () => {
  const { s, repo } = await setup();
  s.saveRule(rule());
  s.saveNote("rule:r1", noteDoc("why"));
  s.deleteRule("r1");
  expect(s.getState().notes).toEqual({});
  expect((await repo.loadAll()).notes).toEqual([]);
});

test("the notifications preference persists", async () => {
  const { s, repo } = await setup();
  expect(s.getState().notifications).toBe(false);
  s.setNotifications(true);
  expect(s.getState().notifications).toBe(true);
  expect((await repo.loadAll()).settings.notifications).toBe(true);
});

// --- reset, import, share ------------------------------------------------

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
  const saved = await repo.loadAll();
  expect([saved.rules, saved.history]).toEqual([[], []]);
  expect(saved.lists.map((l) => [l.id, l.items])).toEqual([["default", []]]); // a fresh default list
  expect(s.getState().lists.map((l) => l.id)).toEqual(["default"]);
});

test("exportData returns everything the user owns", async () => {
  const { s } = await setup();
  s.add("NSE:TCS");
  s.saveRule(rule());
  s.saveNote("instrument:NSE:TCS", noteDoc("hi"));
  const d = s.exportData();
  expect(d.lists[0].items[0].instrumentId).toBe("NSE:TCS");
  expect(d.rules).toEqual([rule()]);
  expect(d.notes.map((n) => n.id)).toEqual(["instrument:NSE:TCS"]);
  expect(d.settings).toEqual({ activeListId: "default", notifications: false, savedScreens: [] });
});

test("importData replaces everything, in storage and on screen", async () => {
  const { s, repo, provider } = await setup();
  s.add("NSE:TCS");
  s.saveRule(rule());
  const incoming: UserData = {
    lists: [list("x", "Imported", ["NSE:INFY"])],
    rules: [rule({ id: "r9", instrumentId: "NSE:INFY", lastObserved: { diff: 1, at: "x" } })],
    history: [],
    notes: [{ id: "instrument:NSE:INFY", doc: noteDoc("imported"), updatedAt: ISO }],
    settings: { activeListId: "x" },
  };
  await s.importData(incoming);
  const st = s.getState();
  expect(st.lists.map((l) => l.id)).toEqual(["x"]);
  expect(st.activeListId).toBe("x");
  expect(ids(s)).toEqual(["NSE:INFY"]);
  expect(st.rules.map((r) => r.id)).toEqual(["r9"]);
  expect(st.rules[0].lastObserved).toBeUndefined();
  expect(Object.keys(st.notes)).toEqual(["instrument:NSE:INFY"]);
  expect(provider.ids).toEqual(["NSE:INFY"]);
  expect((await repo.loadAll()).lists.map((l) => l.id)).toEqual(["x"]);
});

test("addSharedList creates a new list (unique name) with fresh alert rules, and selects it", async () => {
  const { s, repo } = await setup();
  s.createList("Tech picks");
  const r = s.addSharedList("Tech picks", ["NSE:TCS", "NSE:INFY"], [{ instrumentId: "NSE:TCS", kind: "target", condition: { type: "price", direction: "above", threshold: 450000 } }]);
  expect(r).toEqual({ ok: true, name: "Tech picks (2)" });
  const st = s.getState();
  const added = st.lists.find((l) => l.id === st.activeListId)!;
  expect(added.name).toBe("Tech picks (2)");
  expect(added.items.map((i) => i.instrumentId)).toEqual(["NSE:TCS", "NSE:INFY"]);
  expect(st.rules.map((x) => [x.instrumentId, x.condition.type === "price" && x.condition.threshold, x.enabled])).toEqual([["NSE:TCS", 450000, true]]);
  expect((await repo.loadAll()).rules.length).toBe(1);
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

// --- research ------------------------------------------------------------

test("saved screens are kept in settings and survive a reload; deleting removes them", async () => {
  const { s, repo } = await setup();
  expect(s.saveScreen("Momentum", { minChangePct: 1 })).toEqual({ ok: true });
  expect(s.getState().screens.map((x) => x.name)).toEqual(["Momentum"]);
  expect((await repo.loadAll()).settings.savedScreens?.[0].filters).toEqual({ minChangePct: 1 });
  expect(s.saveScreen(" ", {})).toEqual({ ok: false, error: "Give the screen a name." });

  const again = await setup(repo);
  expect(again.s.getState().screens.map((x) => x.name)).toEqual(["Momentum"]);
  again.s.deleteScreen(again.s.getState().screens[0].id);
  expect(again.s.getState().screens).toEqual([]);
  expect((await repo.loadAll()).settings.savedScreens).toEqual([]);
});

test("market watch subscribes to the whole catalog while on", async () => {
  const repo = createMemoryRepository();
  await repo.saveList(list("default", "My watchlist", ["NSE:INFY"]));
  const { s, provider, q } = await setup(repo);
  expect(provider.ids).toEqual(["NSE:INFY"]);

  s.setMarketWatch(true);
  expect(provider.ids).toContain("NSE:TCS");
  expect(provider.ids).toContain("NSE:INFY");
  provider.emit(q("NSE:TCS", 101));
  expect(s.quotes.get("NSE:TCS")?.price).toBe(101);

  s.setMarketWatch(false);
  expect(provider.ids).toEqual(["NSE:INFY"]);
  provider.emit(q("NSE:SBIN", 99)); // a late message for an instrument no longer followed
  expect(s.quotes.get("NSE:SBIN")).toBeUndefined();
});

test("exportData carries saved screens; resetAll clears them", async () => {
  const { s } = await setup();
  s.saveScreen("IT", { sectors: ["IT"] });
  expect(s.exportData().settings.savedScreens?.map((x) => x.name)).toEqual(["IT"]);
  await s.resetAll();
  expect(s.getState().screens).toEqual([]);
});

// --- condition alerts and bulk actions -------------------------------------

test("a percent-change rule fires through the session", async () => {
  const repo = createMemoryRepository();
  await repo.saveList(list("a", "Main", ["NSE:TCS"]));
  await repo.putRule(rule({ condition: { type: "percentChange", direction: "above", pct: 2 } }));
  const { s, provider, q, c } = await setup(repo);
  provider.emit(q("NSE:TCS", 101));
  c.advance(1000);
  provider.emit(q("NSE:TCS", 103));
  expect(s.getState().history.map((e) => [e.ruleId, e.value])).toEqual([["r1", 3]]);
});

test("day context is built once per instrument per day, and a moving-average rule uses it", async () => {
  const repo = createMemoryRepository();
  await repo.saveList(list("a", "Main", ["NSE:TCS"]));
  await repo.putRule(rule({ condition: { type: "maCross", direction: "above", period: 50 } }));
  const { s, provider, q, c } = await setup(repo);
  for (const price of [99, 99, 98, 99, 101]) {
    provider.emit(q("NSE:TCS", price));
    c.advance(1000);
  }
  expect(provider.historyCalls).toEqual(["NSE:TCS"]);
  expect(s.getState().history.map((e) => e.level)).toEqual([100]);
  expect(s.ctxFor("NSE:TCS").sma[50]).toBe(100);
  c.advance(24 * 3600 * 1000);
  provider.emit(q("NSE:TCS", 99));
  expect(provider.historyCalls).toEqual(["NSE:TCS", "NSE:TCS"]);
});

test("setRulesEnabled pauses only the given ids and persists them", async () => {
  const repo = createMemoryRepository();
  for (const id of ["r1", "r2", "r3"]) await repo.putRule(rule({ id }));
  const { s } = await setup(repo);
  s.setRulesEnabled(["r1", "r3"], false);
  expect(s.getState().rules.map((r) => [r.id, r.enabled])).toEqual([["r1", false], ["r2", true], ["r3", false]]);
  const again = await setup(repo);
  expect(again.s.getState().rules.map((r) => r.enabled)).toEqual([false, true, false]);
});

test("deleteRules removes only the given ids and their notes", async () => {
  const repo = createMemoryRepository();
  for (const id of ["r1", "r2", "r3"]) await repo.putRule(rule({ id }));
  const { s } = await setup(repo);
  s.saveNote("rule:r1", noteDoc("one"));
  s.saveNote("rule:r2", noteDoc("two"));
  s.deleteRules(["r1", "r3"]);
  expect(s.getState().rules.map((r) => r.id)).toEqual(["r2"]);
  expect(Object.keys(s.getState().notes)).toEqual(["rule:r2"]);
  const again = await setup(repo);
  expect(again.s.getState().rules.map((r) => r.id)).toEqual(["r2"]);
});

test("copyRule creates a rule on the target instrument that survives reload", async () => {
  const repo = createMemoryRepository();
  await repo.putRule(rule({ condition: { type: "rsiLevel", direction: "below", level: 30 }, firedAt: ISO }));
  const { s } = await setup(repo);
  expect(s.copyRule("r1", "NSE:TCS")).toBeUndefined();
  const id = s.copyRule("r1", "NSE:INFY");
  expect(id).toBeString();
  const again = await setup(repo);
  const copy = again.s.getState().rules.find((r) => r.id === id)!;
  expect(copy).toMatchObject({ instrumentId: "NSE:INFY", condition: { type: "rsiLevel", direction: "below", level: 30 } });
  expect(copy.firedAt).toBeUndefined();
});

test("bulk actions before ready do nothing", async () => {
  const repo = createMemoryRepository();
  await repo.putRule(rule());
  const gate = deferred();
  const s = createSession({ provider: fakeProvider() as QuoteProvider, openRepository: async () => (await gate.promise, repo) });
  const started = s.start();
  s.setRulesEnabled(["r1"], false);
  s.deleteRules(["r1"]);
  expect(s.copyRule("r1", "NSE:INFY")).toBeUndefined();
  gate.resolve();
  await started;
  expect(s.getState().rules.map((r) => [r.id, r.enabled])).toEqual([["r1", true]]);
});

test("a repeating rule that re-arms after its cooldown is shown (and saved) as watching again", async () => {
  const { s, provider, repo, c, q } = await setup();
  s.add("NSE:TCS");
  s.saveRule(rule({ repeat: { cooldownMinutes: 5 } }));
  provider.emit(q("NSE:TCS", 100));
  provider.emit(q("NSE:TCS", 106));
  expect(s.getState().rules[0].firedAt).toBeDefined();
  c.advance(6 * 60_000);
  provider.emit(q("NSE:TCS", 107)); // cooldown over: re-arms, needs a fresh crossing
  expect(s.getState().rules[0].firedAt).toBeUndefined();
  expect((await repo.loadAll()).rules[0].firedAt).toBeUndefined();
  expect(s.getState().history.length).toBe(1);
});
