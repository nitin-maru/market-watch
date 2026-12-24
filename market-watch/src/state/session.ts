import { buildDayContext, EMPTY_CONTEXT, type Condition, type DayContext } from "@/alerts/conditions";
import { istDate } from "@/domain/time";
import { applyRuleEdit, copyRule as copyRuleTo, createRule, rearmRule, setRuleEnabled } from "@/alerts/rules";
import type { AlertEvent, AlertRule, Quote, RuleKind, Watchlist, WatchlistItem } from "@/domain/types";
import type { QuoteProvider } from "@/feed/provider";
import { isEmptyNote, noteId, type Note, type NoteDoc } from "@/notes/note";
import { loadUserState } from "@/storage/load";
import { HISTORY_LIMIT, type Repository, type Settings, type UserData } from "@/storage/types";
import { INSTRUMENTS } from "@/data/catalog";
import { deleteScreen as deleteScreenIn, saveScreen as saveScreenIn, type SavedScreen, type ScreenFilters } from "@/research/screener";
import { createList, deleteList, MAX_LIST_NAME, MAX_LISTS, newDefaultList, renameList, updateListItems, watchedIds } from "@/watchlist/lists";
import { addItem, moveItem, removeItem, setPinned } from "@/watchlist/ordering";
import { setItemTags } from "@/watchlist/tags";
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
  lists: Watchlist[];
  activeListId: string;
  /** Items of the active list. */
  watchlist: WatchlistItem[];
  rules: AlertRule[];
  history: AlertEvent[];
  toasts: AlertEvent[];
  notes: Readonly<Record<string, Note>>;
  notifications: boolean;
  screens: SavedScreen[];
};

export type ActionResult = { ok: true } | { ok: false; error: string };

/** An alert level carried by a share link (no ids or state, just the level). */
export type SharedLevel = { instrumentId: string; kind: RuleKind; condition: Condition };

export type Session = {
  readonly provider: QuoteProvider;
  /** Latest prices, kept apart from `getState()` so ticks only re-render what shows them. */
  readonly quotes: QuoteStore;
  getState(): SessionState;
  subscribe(listener: () => void): () => void;
  /** Load saved data (once), then follow every list on the feed. Safe to call again after stop(). */
  start(): Promise<void>;
  stop(): void;
  // Active list
  add(instrumentId: string): void;
  remove(instrumentId: string): void;
  pin(instrumentId: string, pinned: boolean): void;
  move(instrumentId: string, delta: -1 | 1): void;
  setTags(instrumentId: string, tags: string[]): void;
  // Lists
  createList(name: string): ActionResult;
  renameList(id: string, name: string): ActionResult;
  deleteList(id: string): ActionResult;
  selectList(id: string): void;
  /** Copy a shared list in as a new, selected list; returns the name it was saved under. */
  addSharedList(name: string, instrumentIds: string[], levels: SharedLevel[]): { ok: true; name: string } | { ok: false; error: string };
  // Alerts
  saveRule(rule: AlertRule): void;
  deleteRule(id: string): void;
  toggleRule(id: string, enabled: boolean): void;
  rearm(id: string): void;
  bookmarkRule(id: string, bookmarked: boolean): void;
  /** Pause or resume several alerts at once (e.g. everything shown in a group). */
  setRulesEnabled(ids: string[], enabled: boolean): void;
  deleteRules(ids: string[]): void;
  /** The same alert on another instrument; returns the new rule's id. */
  copyRule(id: string, toInstrumentId: string): string | undefined;
  /** Levels from completed daily candles for today (IST), built once per instrument per day. */
  ctxFor(instrumentId: string): DayContext;
  dismissToast(id: string): void;
  // Notes and settings
  saveNote(id: string, doc: NoteDoc): void;
  setNotifications(enabled: boolean): void;
  // Research
  saveScreen(name: string, filters: ScreenFilters): ActionResult;
  deleteScreen(id: string): void;
  /** While on, the feed covers every catalog instrument (for movers, heatmap and screener), not just the lists. */
  setMarketWatch(on: boolean): void;
  // Whole data set
  exportData(): UserData;
  importData(data: UserData): Promise<void>;
  resetAll(): Promise<void>;
};

type Options = {
  provider: QuoteProvider;
  openRepository: () => Promise<Repository>;
  now?: () => Date;
  newId?: () => string;
  /** Called with alerts as they fire (e.g. to show browser notifications). */
  onEvents?: (events: AlertEvent[]) => void;
};

const CATALOG_IDS = INSTRUMENTS.map((i) => i.id);

const activeItems = (lists: Watchlist[], id: string) => lists.find((l) => l.id === id)?.items ?? [];

/** "Tech picks" → "Tech picks (2)" if taken, keeping within the name limit. */
function uniqueName(lists: Watchlist[], wanted: string): string {
  const base = wanted.trim().replace(/\s+/g, " ").slice(0, MAX_LIST_NAME) || "Shared list";
  const taken = new Set(lists.map((l) => l.name.toLowerCase()));
  if (!taken.has(base.toLowerCase())) return base;
  for (let n = 2; ; n++) {
    const suffix = ` (${n})`;
    const name = base.slice(0, MAX_LIST_NAME - suffix.length) + suffix;
    if (!taken.has(name.toLowerCase())) return name;
  }
}

/**
 * The app's core, free of React: loads storage, follows the feed, evaluates
 * alerts and persists changes. React binds to it in `app-store.tsx`.
 */
export function createSession({ provider, openRepository, now = () => new Date(), newId = () => crypto.randomUUID(), onEvents }: Options): Session {
  const quotes = createQuoteStore();
  const listeners = new Set<() => void>();
  let state: SessionState = {
    ready: false, persistent: true, needsReload: false, lists: [], activeListId: "", watchlist: [], rules: [], history: [], toasts: [], notes: {}, notifications: false, screens: [],
  };

  // Rules change on every tick (baselines); only visible changes are published to `state`.
  let rules: AlertRule[] = [];
  let repo: Repository | undefined;
  let loading: Promise<void> | undefined;
  let running = false;
  let marketWatch = false;
  let resetting = false;
  let feedKey = "";
  let watched = new Set<string>();
  let unsubscribeFeed: (() => void) | undefined;
  const lastCached = new Map<string, number>();
  const contexts = new Map<string, DayContext>();

  const ctxFor = (id: string): DayContext => {
    const date = istDate(now());
    const cached = contexts.get(id);
    if (cached?.date === date) return cached;
    const history = provider.dailyHistory?.(id);
    const ctx = history ? buildDayContext(history, date) : { ...EMPTY_CONTEXT, date };
    contexts.set(id, ctx);
    return ctx;
  };

  const setState = (patch: Partial<SessionState>) => {
    state = { ...state, ...patch };
    if (patch.lists || patch.activeListId !== undefined) state.watchlist = activeItems(state.lists, state.activeListId);
    listeners.forEach((l) => l());
  };

  // Storage errors (e.g. after another tab closed the database) must not surface as unhandled rejections.
  const persist = (p: Promise<unknown> | undefined) => void p?.catch(() => {});

  /** User actions before loading finishes would be overwritten by it (or wipe saved data). */
  const canAct = () => state.ready && !resetting;

  const settings = (): Settings => ({ activeListId: state.activeListId, notifications: state.notifications, savedScreens: state.screens });

  const syncFeed = () => {
    const ids = !running ? [] : marketWatch ? [...new Set([...watchedIds(state.lists), ...CATALOG_IDS])].sort() : watchedIds(state.lists);
    watched = new Set(ids);
    const key = ids.join(",");
    if (key === feedKey) return;
    unsubscribeFeed?.();
    unsubscribeFeed = undefined;
    feedKey = key;
    if (key) unsubscribeFeed = provider.subscribe(ids, onQuote);
  };

  const onQuote = (q: Quote) => {
    if (!canAct() || !watched.has(q.instrumentId)) return;
    const at = now();
    quotes.set(q);
    const before = rules;
    const out = processTick(rules, q, at, ctxFor);
    rules = out.rules;
    // A repeating rule whose cooldown passed was re-armed: save it and show it as watching again.
    const rearmed = out.changed.filter((r) => !r.firedAt && before.find((b) => b.id === r.id)?.firedAt);
    for (const r of rearmed) persist(repo?.putRule(r));
    if (rearmed.length && !out.events.length) setState({ rules });
    if (out.events.length) {
      for (const r of out.changed) if (r.firedAt) persist(repo?.putRule(r));
      for (const e of out.events) persist(repo?.addEvent(e));
      setState({
        rules,
        history: [...out.events, ...state.history].slice(0, HISTORY_LIMIT),
        toasts: [...out.events, ...state.toasts].slice(0, TOAST_LIMIT),
      });
      onEvents?.(out.events);
    }
    const last = lastCached.get(q.instrumentId);
    if (last === undefined || at.getTime() - last >= QUOTE_CACHE_MS) {
      lastCached.set(q.instrumentId, at.getTime());
      persist(repo?.cacheQuote(q));
    }
  };

  /** Publish new lists, save the ones that changed, and follow the feed. */
  const commitLists = (next: Watchlist[], activeListId = state.activeListId) => {
    const before = new Map(state.lists.map((l) => [l.id, l]));
    for (const l of next) if (before.get(l.id) !== l) persist(repo?.saveList(l));
    for (const id of before.keys()) if (!next.some((l) => l.id === id)) persist(repo?.deleteList(id));
    const switched = activeListId !== state.activeListId;
    setState({ lists: next, activeListId });
    if (switched) persist(repo?.putSettings(settings()));
    syncFeed();
  };

  const updateActive = (fn: (items: WatchlistItem[]) => WatchlistItem[]) => {
    if (!canAct()) return;
    const next = updateListItems(state.lists, state.activeListId, fn);
    if (next !== state.lists) commitLists(next);
  };

  const listAction = (r: { ok: true; lists: Watchlist[] } | { ok: false; error: string }, activeListId?: string): ActionResult => {
    if (!r.ok) return r;
    commitLists(r.lists, activeListId && r.lists.some((l) => l.id === activeListId) ? activeListId : r.lists[0].id);
    return { ok: true };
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

  const removeNote = (id: string) => {
    if (!state.notes[id]) return;
    const rest = { ...state.notes };
    delete rest[id];
    setState({ notes: rest });
    persist(repo?.deleteNote(id));
  };

  /** Put a full data set on screen (after load or import). */
  const show = (data: UserData) => {
    let lists = data.lists;
    if (lists.length === 0) {
      lists = [newDefaultList(now().toISOString())];
      persist(repo?.saveList(lists[0]));
    }
    lists = [...lists].sort((a, b) => a.position - b.position);
    const activeListId = lists.some((l) => l.id === data.settings.activeListId) ? data.settings.activeListId! : lists[0].id;
    // Baselines are not trusted across sessions: the first fresh tick re-establishes them.
    rules = data.rules.map((x) => ({ ...x, lastObserved: undefined }));
    setState({
      lists,
      activeListId,
      rules,
      history: data.history,
      toasts: [],
      notes: Object.fromEntries(data.notes.map((n) => [n.id, n])),
      notifications: data.settings.notifications ?? false,
      screens: data.settings.savedScreens ?? [],
    });
    syncFeed();
  };

  const load = async () => {
    const { repo: r, data, cached } = await loadUserState(openRepository);
    repo = r;
    r.onClose(() => setState({ needsReload: true }));
    quotes.setMany(cached);
    setState({ ready: true, persistent: r.persistent });
    show(data);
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

    add: (id) => updateActive((l) => addItem(l, id)),
    remove: (id) => updateActive((l) => removeItem(l, id)),
    pin: (id, pinned) => updateActive((l) => setPinned(l, id, pinned, now().toISOString())),
    move: (id, delta) => updateActive((l) => moveItem(l, id, delta)),
    setTags: (id, tags) => updateActive((l) => setItemTags(l, id, tags)),

    createList(name) {
      if (!canAct()) return { ok: false, error: "Still loading." };
      const id = newId();
      return listAction(createList(state.lists, name, id, now().toISOString()), id);
    },
    renameList(id, name) {
      if (!canAct()) return { ok: false, error: "Still loading." };
      return listAction(renameList(state.lists, id, name), state.activeListId);
    },
    deleteList(id) {
      if (!canAct()) return { ok: false, error: "Still loading." };
      return listAction(deleteList(state.lists, id), state.activeListId === id ? undefined : state.activeListId);
    },
    selectList(id) {
      if (canAct() && id !== state.activeListId && state.lists.some((l) => l.id === id)) commitLists(state.lists, id);
    },
    addSharedList(name, instrumentIds, levels) {
      if (!canAct()) return { ok: false, error: "Still loading." };
      if (state.lists.length >= MAX_LISTS) return { ok: false, error: `You can have up to ${MAX_LISTS} lists. Delete one first.` };
      const id = newId();
      const listName = uniqueName(state.lists, name);
      const created = createList(state.lists, listName, id, now().toISOString());
      if (!created.ok) return created;
      const items = instrumentIds.reduce((acc, i) => addItem(acc, i), [] as WatchlistItem[]);
      listAction({ ok: true, lists: updateListItems(created.lists, id, () => items) }, id);
      const at = now().toISOString();
      const added = levels.map((lv) => createRule(lv, at, newId()));
      if (added.length) {
        rules = [...rules, ...added];
        setState({ rules });
        for (const r of added) persist(repo?.putRule(r));
      }
      return { ok: true, name: listName };
    },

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
      removeNote(noteId.rule(id));
    },
    toggleRule: (id, enabled) => updateRule(id, (r) => setRuleEnabled(r, enabled)),
    rearm: (id) => updateRule(id, rearmRule),
    bookmarkRule: (id, bookmarked) => updateRule(id, (r) => ({ ...r, bookmarked })),
    setRulesEnabled(ids, enabled) {
      if (!canAct()) return;
      const pick = new Set(ids);
      const changed: AlertRule[] = [];
      const next = rules.map((r) => {
        if (!pick.has(r.id) || r.enabled === enabled) return r;
        const u = setRuleEnabled(r, enabled);
        changed.push(u);
        return u;
      });
      if (!changed.length) return;
      putRules(next);
      for (const r of changed) persist(repo?.putRule(r));
    },
    deleteRules(ids) {
      if (!canAct()) return;
      const pick = new Set(ids);
      const gone = rules.filter((r) => pick.has(r.id));
      if (!gone.length) return;
      putRules(rules.filter((r) => !pick.has(r.id)));
      for (const r of gone) {
        persist(repo?.deleteRule(r.id));
        removeNote(noteId.rule(r.id));
      }
    },
    copyRule(id, toInstrumentId) {
      if (!canAct()) return undefined;
      const src = rules.find((r) => r.id === id);
      if (!src || src.instrumentId === toInstrumentId) return undefined;
      const copy = copyRuleTo(src, toInstrumentId, now().toISOString(), newId());
      putRules([...rules, copy], copy);
      return copy.id;
    },
    ctxFor,
    dismissToast: (id) => setState({ toasts: state.toasts.filter((t) => t.id !== id) }),

    saveNote(id, doc) {
      if (!canAct()) return;
      if (isEmptyNote(doc)) return removeNote(id);
      const note: Note = { id, doc, updatedAt: now().toISOString() };
      setState({ notes: { ...state.notes, [id]: note } });
      persist(repo?.putNote(note));
    },
    setNotifications(enabled) {
      if (!canAct() || enabled === state.notifications) return;
      setState({ notifications: enabled });
      persist(repo?.putSettings(settings()));
    },

    saveScreen(name, filters) {
      if (!canAct()) return { ok: false, error: "Still loading. Try again in a moment." };
      const r = saveScreenIn(state.screens, name, filters, newId(), now().toISOString());
      if (!r.ok) return r;
      setState({ screens: r.screens });
      persist(repo?.putSettings(settings()));
      return { ok: true };
    },
    deleteScreen(id) {
      if (!canAct()) return;
      const screens = deleteScreenIn(state.screens, id);
      if (screens === state.screens) return;
      setState({ screens });
      persist(repo?.putSettings(settings()));
    },
    setMarketWatch(on) {
      if (on === marketWatch) return;
      marketWatch = on;
      syncFeed();
    },

    exportData: () => ({
      lists: state.lists,
      rules: rules.map((r) => {
        const copy = { ...r };
        delete copy.lastObserved; // run-time baseline, not user data
        return copy;
      }),
      history: state.history,
      notes: Object.values(state.notes),
      settings: settings(),
    }),
    async importData(data) {
      if (!canAct()) return;
      // Write first: if storage refuses, nothing on screen changes and the caller can report it.
      await repo?.replaceAll(data);
      lastCached.clear();
      show(data);
    },
    async resetAll() {
      if (!canAct()) return;
      // Clear in memory first, so nothing that arrives while storage is clearing can write old data back.
      resetting = true;
      rules = [];
      const fresh = newDefaultList(now().toISOString());
      setState({ lists: [fresh], activeListId: fresh.id, rules, history: [], toasts: [], notes: {}, notifications: false, screens: [] });
      syncFeed();
      quotes.clear();
      lastCached.clear();
      try {
        await repo?.clearUserData();
        persist(repo?.saveList(fresh));
      } finally {
        resetting = false;
      }
    },
  };
}
