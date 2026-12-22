# Market Watch (Foundation + Rules on demo feed) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A responsive, local-first Next.js watchlist for ~50 NSE/BSE instruments with pinning and once-only price alerts, driven by a clearly labelled simulated feed.

**Architecture:** Pure TypeScript domain modules (catalog, watchlist ordering, freshness, alert evaluator, tick processing) with no React or browser dependencies, each unit-tested with `bun test`. A `QuoteProvider` interface isolates the demo feed so a real provider can replace it later. A repository over IndexedDB (via `idb`) persists user data. A single client-side React context glues feed → processor → repository → UI.

**Tech Stack:** Next.js (App Router, latest via create-next-app), TypeScript, Tailwind CSS, Bun (runtime, package manager, test runner), `idb`, `fake-indexeddb` (tests only).

**Spec:** `docs/superpowers/specs/2026-12-22-market-watch-design.md` (approved design), which implements phases 1 and 3 of `/spec.md`. Read both.

## Global Constraints

- App lives in `/Users/nitinmaru/claude-learning/market-watch/`. Do not modify the root `index.html`; `CLAUDE.md` is updated only in Task 9.
- All prices are integer **paise** (`number`, ₹1 = 100). Never store or compare rupee floats. Format only at the UI edge.
- Feed badge labels exactly: `Demo`, `Stale` (also `Live`, `Delayed` exist in the type for future providers).
- Alert titles exactly: `Your target or stop loss hit.` (kinds `target`, `stopLoss`) and `Your price reminder hit.` (kind `reminder`).
- Stale threshold: `STALE_AFTER_MS = 10_000`.
- No order placement, no advice copy. Footer disclaimer: `Informational only. Alerts use observed demo feed updates, may be delayed or missed, and are not orders.`
- Colour is never the only signal: price change shows `▲`/`▼` plus sign; feed status shows text.
- Animations use Tailwind `motion-safe:` variants only.
- Interactive controls keyboard-operable with visible focus (`focus-visible:ring-2`).
- No horizontal overflow at 360 px width.

## Review Focus

1. **Rule created when price is already past the threshold** → must not fire immediately; the editor shows "Price is already above/below this level". Test: Task 5 `isAlreadyPast`, Task 5 first-observation test.
2. **Messy threshold input** (`"1,234.5"`, `" 99 "`, `"abc"`, `"0"`, `"-5"`, `"12.345"`) → accepted ones parse to exact paise, others rejected with a message. Test: Task 1 `parseRupees`.
3. **Feed goes stale (tab backgrounded, feed paused)** → stale quotes neither fire nor update the rule's baseline. Test: Task 5.
4. **Rule paused, price crosses, rule resumed** → no alert for the crossing that happened while paused. Test: Task 5 `setRuleEnabled`.
5. **IndexedDB unavailable** (blocked / private mode) → app runs on an in-memory repository and shows a "Not saved on this device" banner instead of crashing. Test: Task 6.

---

### Task 1: Scaffold, domain types and money helpers

**Files:**
- Create: `market-watch/` (via create-next-app), `market-watch/src/domain/types.ts`, `market-watch/src/domain/money.ts`
- Test: `market-watch/src/domain/money.test.ts`

**Interfaces:**
- Produces (`types.ts`):
  ```ts
  export type Exchange = "NSE" | "BSE";
  export type Instrument = { id: string; exchange: Exchange; symbol: string; name: string; instrumentType: "equity" | "index" };
  export type FeedMode = "live" | "delayed" | "demo";
  export type Quote = { instrumentId: string; price: number; prevClose: number; currency: "INR"; source: string; feedMode: FeedMode; exchangeTimestamp: string; receivedAt: string };
  export type RuleKind = "reminder" | "target" | "stopLoss";
  export type Direction = "above" | "below";
  export type AlertRule = { id: string; instrumentId: string; kind: RuleKind; direction: Direction; threshold: number; enabled: boolean; bookmarked: boolean; createdAt: string; lastObserved?: { price: number; at: string }; firedAt?: string };
  export type WatchlistItem = { instrumentId: string; pinned: boolean; pinnedAt?: string; position: number };
  export type AlertEvent = { id: string; ruleId: string; instrumentId: string; kind: RuleKind; direction: Direction; threshold: number; price: number; at: string };
  ```
  `id` for Instrument is `"NSE:RELIANCE"` form. Prices/thresholds in paise.
- Produces (`money.ts`):
  `parseRupees(input: string): { ok: true; paise: number } | { ok: false; error: string }`,
  `formatINR(paise: number): string` (e.g. `"₹1,234.50"`, en-IN grouping),
  `change(price: number, prevClose: number): { abs: number; pct: number }` (abs in paise, pct rounded to 2 dp).

- [ ] **Step 1: Install Bun and init git**

Run: `brew install oven-sh/bun/bun && bun --version` (if Homebrew is unavailable, ask the user before running the curl installer). Then `cd /Users/nitinmaru/claude-learning && git init`.
Expected: a Bun version prints; `Initialized empty Git repository`.

- [ ] **Step 2: Scaffold the app**

Run: `cd /Users/nitinmaru/claude-learning && bunx create-next-app@latest market-watch --ts --tailwind --eslint --app --src-dir --import-alias "@/*" --use-bun --yes`, then `cd market-watch && bun add idb && bun add -d fake-indexeddb`.
Add a root `.gitignore` containing `.setting.local.json` (leave the existing empty dotfiles alone).
Expected: `bun run build` succeeds.

- [ ] **Step 3: Write failing tests** in `src/domain/money.test.ts` (`import { test, expect } from "bun:test"`):

```ts
test("parseRupees accepts clean and grouped input", () => {
  expect(parseRupees("1234.5")).toEqual({ ok: true, paise: 123450 });
  expect(parseRupees("1,234.50")).toEqual({ ok: true, paise: 123450 });
  expect(parseRupees(" 99 ")).toEqual({ ok: true, paise: 9900 });
  expect(parseRupees("0.05")).toEqual({ ok: true, paise: 5 });
});
test("parseRupees rejects bad input", () => {
  for (const s of ["", "abc", "0", "-5", "12.345", "1e3", "Infinity"]) expect(parseRupees(s).ok).toBe(false);
});
test("formatINR uses Indian grouping", () => {
  expect(formatINR(12345678950)).toBe("₹12,34,56,789.50");
});
test("change computes abs and pct", () => {
  expect(change(10500, 10000)).toEqual({ abs: 500, pct: 5 });
  expect(change(9950, 10000)).toEqual({ abs: -50, pct: -0.5 });
});
```

- [ ] **Step 4: Run** `bun test src/domain` — Expected: FAIL (module not found).
- [ ] **Step 5: Implement** `types.ts` and `money.ts`. `parseRupees`: strip spaces and commas, match `/^\d+(\.\d{1,2})?$/`, build paise from integer and fraction strings (no float multiply), reject 0.
- [ ] **Step 6: Run** `bun test src/domain` — Expected: PASS.
- [ ] **Step 7: Commit**

```bash
git add .gitignore market-watch docs
git commit -m "Scaffold market-watch app with domain types and money helpers"
```

### Task 2: Instrument catalog and search

**Files:**
- Create: `market-watch/src/data/catalog.ts`
- Test: `market-watch/src/data/catalog.test.ts`

**Interfaces:**
- Consumes: `Instrument` (Task 1)
- Produces: `INSTRUMENTS: readonly Instrument[]`, `getInstrument(id: string): Instrument | undefined`, `searchInstruments(query: string, limit = 20): Instrument[]`, and `DEMO_BASE_PRICES: Record<string, number>` (paise, plausible late-2026 levels, one per instrument).

Catalog: ~45 large NSE equities (NIFTY 50 constituents, e.g. RELIANCE, TCS, HDFCBANK, INFY, ICICIBANK…) plus indices `NSE:NIFTY50` "NIFTY 50", `NSE:BANKNIFTY` "NIFTY Bank", `BSE:SENSEX` "S&P BSE SENSEX", and ~3 BSE equity listings (e.g. `BSE:RELIANCE`) to prove both exchanges.

- [ ] **Step 1: Write failing tests**

```ts
test("catalog ids are unique and match exchange:symbol", () => {
  const ids = INSTRUMENTS.map(i => i.id);
  expect(new Set(ids).size).toBe(ids.length);
  for (const i of INSTRUMENTS) expect(i.id).toBe(`${i.exchange}:${i.symbol}`);
  expect(INSTRUMENTS.length).toBeGreaterThanOrEqual(45);
});
test("every instrument has a base price", () => {
  for (const i of INSTRUMENTS) expect(DEMO_BASE_PRICES[i.id]).toBeGreaterThan(0);
});
test("search is case-insensitive, symbol-prefix matches rank first", () => {
  const r = searchInstruments("rel");
  expect(r[0].symbol).toBe("RELIANCE");
  expect(searchInstruments("bank").some(i => i.id === "NSE:BANKNIFTY")).toBe(true);
});
test("empty or whitespace query returns []", () => {
  expect(searchInstruments("  ")).toEqual([]);
});
test("limit caps results", () => {
  expect(searchInstruments("a", 5).length).toBeLessThanOrEqual(5);
});
```

- [ ] **Step 2: Run** `bun test src/data` — Expected: FAIL.
- [ ] **Step 3: Implement.** Ranking: exact symbol, then symbol prefix, then name contains; stable by symbol within a rank.
- [ ] **Step 4: Run** `bun test src/data` — Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "Add instrument catalog and search" -- market-watch/src/data`

### Task 3: Watchlist ordering

**Files:**
- Create: `market-watch/src/watchlist/ordering.ts`
- Test: `market-watch/src/watchlist/ordering.test.ts`

**Interfaces:**
- Consumes: `WatchlistItem`
- Produces (all pure, return new arrays):
  `addItem(list: WatchlistItem[], instrumentId: string): WatchlistItem[]` (no-op if present; appended unpinned at end),
  `removeItem(list, instrumentId)`,
  `setPinned(list, instrumentId, pinned: boolean, now: string)`,
  `moveItem(list, instrumentId, delta: -1 | 1)` (moves within its own section only),
  `splitSections(list): { pinned: WatchlistItem[]; others: WatchlistItem[] }` (each sorted by `position`).

Pinning places the item at position 0 of the pinned section (most recently pinned first); unpinning places it at the top of the others section. Positions are renumbered 0..n-1 within each section after every change.

- [ ] **Step 1: Write failing tests**: `addItem twice keeps one entry`; `newly pinned item is first in pinned section`; `unpinned item goes to top of others`; `moveItem up at section top is a no-op and never crosses sections`; `removeItem renumbers positions`.
- [ ] **Step 2: Run** `bun test src/watchlist` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `bun test src/watchlist` — Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "Add watchlist ordering" -- market-watch/src/watchlist`

### Task 4: Quote provider interface, demo feed, freshness

**Files:**
- Create: `market-watch/src/feed/provider.ts`, `market-watch/src/feed/demo-provider.ts`, `market-watch/src/feed/freshness.ts`
- Test: `market-watch/src/feed/demo-provider.test.ts`, `market-watch/src/feed/freshness.test.ts`

**Interfaces:**
- Consumes: `Quote`, `DEMO_BASE_PRICES`, `INSTRUMENTS`
- Produces:
  ```ts
  // provider.ts
  export type MarketStatus = { state: "open" | "closed"; label: string };
  export interface QuoteProvider {
    readonly source: string;
    subscribe(instrumentIds: string[], onQuote: (q: Quote) => void): () => void; // returns unsubscribe
    marketStatus(now: Date): MarketStatus;
    pause(): void; resume(): void;
  }
  // demo-provider.ts
  export function createDemoProvider(opts?: { tickMs?: number; random?: () => number; now?: () => Date; setInterval?: typeof setInterval; clearInterval?: typeof clearInterval }): QuoteProvider;
  // freshness.ts
  export const STALE_AFTER_MS = 10_000;
  export type FeedBadge = "Live" | "Delayed" | "Demo" | "Stale";
  export function isStale(q: Quote, now: Date): boolean; // now - receivedAt > STALE_AFTER_MS
  export function feedBadge(q: Quote | undefined, now: Date): FeedBadge | "Unavailable";
  ```
Demo feed: `source = "Simulated demo feed"`, `feedMode = "demo"`, default `tickMs = 1500`; each tick, every subscribed instrument moves by a random walk of at most ±0.3% rounded to whole paise (min price 5 paise); `prevClose` = base price. Emits an initial quote immediately on subscribe. `marketStatus` always `{ state: "open", label: "Demo market (always open)" }` — the demo has no exchange calendar, and the label must not imply real hours.

- [ ] **Step 1: Write failing tests**: with fake interval + seeded `random`: `emits initial quote per id on subscribe`; `each tick stays within ±0.3% and is an integer`; `unsubscribe stops ticks`; `pause stops ticks, resume restarts`; freshness: `isStale false at 10_000ms, true at 10_001ms`; `feedBadge returns "Demo" when fresh, "Stale" when stale, "Unavailable" when undefined`.
- [ ] **Step 2: Run** `bun test src/feed` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `bun test src/feed` — Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "Add quote provider interface, demo feed, freshness" -- market-watch/src/feed`

### Task 5: Alert rules and evaluator

**Files:**
- Create: `market-watch/src/alerts/rules.ts`, `market-watch/src/alerts/evaluator.ts`
- Test: `market-watch/src/alerts/rules.test.ts`, `market-watch/src/alerts/evaluator.test.ts`

**Interfaces:**
- Consumes: `AlertRule`, `AlertEvent`, `Quote`, `isStale`
- Produces:
  ```ts
  // rules.ts
  export function createRule(input: { instrumentId: string; kind: RuleKind; direction: Direction; threshold: number }, now: string, id?: string): AlertRule; // enabled true, bookmarked false, id via crypto.randomUUID()
  export function defaultDirection(kind: RuleKind): Direction; // target→"above", stopLoss→"below", reminder→"above"
  export function setRuleEnabled(rule: AlertRule, enabled: boolean): AlertRule; // clears lastObserved on either change
  export function rearmRule(rule: AlertRule): AlertRule; // clears firedAt and lastObserved
  export function isAlreadyPast(rule: Pick<AlertRule,"direction"|"threshold">, price: number): boolean; // above: price >= threshold; below: price <= threshold
  export function alertTitle(kind: RuleKind): string; // exact copy from Global Constraints
  // evaluator.ts
  export function evaluateRule(rule: AlertRule, q: Quote, now: Date): { rule: AlertRule; event?: AlertEvent };
  ```
Evaluator algorithm (in order): return unchanged if `q.instrumentId !== rule.instrumentId`, `!rule.enabled`, `rule.firedAt` set, or `isStale(q, now)`. If no `lastObserved`: set baseline, no event. Else fire when `above`: `prev < threshold && price >= threshold`; `below`: `prev > threshold && price <= threshold`. Always update `lastObserved` to `{ price, at: q.exchangeTimestamp }`; on fire set `firedAt = now.toISOString()` and return an `AlertEvent`.

- [ ] **Step 1: Write failing tests**:
  - `fires once on upward cross` (prev 9900, price 10000, threshold 10000 above → event; next tick 10100 → no event)
  - `fires on downward cross for stop loss`
  - `first observation only sets baseline even if already past`
  - `stale quote neither fires nor updates lastObserved`
  - `disabled rule ignores quotes; re-enabling then ticking past a crossing that happened while paused does not fire` (use `setRuleEnabled`)
  - `rearmRule allows firing again on a later cross`
  - `isAlreadyPast` both directions, boundary equal = true
  - `alertTitle` exact strings for all three kinds
- [ ] **Step 2: Run** `bun test src/alerts` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `bun test src/alerts` — Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "Add alert rules and crossing evaluator" -- market-watch/src/alerts`

### Task 6: Local repository (IndexedDB + memory fallback)

**Files:**
- Create: `market-watch/src/storage/repository.ts`, `market-watch/src/storage/idb-repository.ts`, `market-watch/src/storage/memory-repository.ts`
- Test: `market-watch/src/storage/repository.test.ts`

**Interfaces:**
- Consumes: `WatchlistItem`, `AlertRule`, `AlertEvent`, `Quote`
- Produces:
  ```ts
  export interface Repository {
    readonly persistent: boolean;
    loadAll(): Promise<{ watchlist: WatchlistItem[]; rules: AlertRule[]; history: AlertEvent[] }>;
    saveWatchlist(items: WatchlistItem[]): Promise<void>;   // replaces all
    putRule(rule: AlertRule): Promise<void>;
    deleteRule(id: string): Promise<void>;
    addEvent(e: AlertEvent): Promise<void>;                 // history capped at 200 newest
    cacheQuote(q: Quote): Promise<void>; loadQuoteCache(): Promise<Quote[]>;
    clearUserData(): Promise<void>;                         // watchlist, rules, history, quote cache
  }
  export async function openRepository(idb?: IDBFactory | undefined): Promise<Repository>; // defaults to globalThis.indexedDB
  ```
DB name `market-watch`, version `1`, stores: `watchlist` (key `instrumentId`), `rules` (key `id`), `history` (key `id`, index `at`), `quoteCache` (key `instrumentId`). Keep a `SCHEMA_VERSION = 1` constant and an `upgrade` switch on `oldVersion` so later migrations slot in. `openRepository` returns the memory repository (`persistent: false`) when the factory is undefined or opening throws/is blocked.

- [ ] **Step 1: Write failing tests** (import `"fake-indexeddb/auto"` at top; use a fresh `new IDBFactory()` per test from `fake-indexeddb`):
  - `round-trips watchlist, rules, history across reopen`
  - `deleteRule removes it`
  - `history keeps the 200 newest`
  - `clearUserData empties everything`
  - `openRepository(undefined-factory) returns memory repo with persistent false` (pass an object whose `open` throws)
- [ ] **Step 2: Run** `bun test src/storage` — Expected: FAIL.
- [ ] **Step 3: Implement** with `idb`'s `openDB`.
- [ ] **Step 4: Run** `bun test src/storage` — Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "Add local repository with IndexedDB and memory fallback" -- market-watch/src/storage`

### Task 7: Tick processor and app store

**Files:**
- Create: `market-watch/src/state/process-tick.ts`, `market-watch/src/state/app-store.tsx`
- Test: `market-watch/src/state/process-tick.test.ts`

**Interfaces:**
- Consumes: everything above.
- Produces:
  ```ts
  // process-tick.ts (pure)
  export function processTick(rules: AlertRule[], q: Quote, now: Date): { rules: AlertRule[]; changed: AlertRule[]; events: AlertEvent[] };
  // app-store.tsx ("use client")
  export function AppStoreProvider(props: { children: React.ReactNode; provider?: QuoteProvider; repository?: Repository }): JSX.Element;
  export function useAppStore(): {
    ready: boolean; persistent: boolean;
    watchlist: WatchlistItem[]; quotes: Record<string, Quote>; rules: AlertRule[]; history: AlertEvent[];
    toasts: AlertEvent[]; dismissToast(id: string): void;
    now: Date; marketStatus: MarketStatus; source: string;
    add(id: string): void; remove(id: string): void; pin(id: string, pinned: boolean): void; move(id: string, delta: -1 | 1): void;
    saveRule(r: AlertRule): void; deleteRule(id: string): void; toggleRule(id: string, enabled: boolean): void; rearm(id: string): void; bookmarkRule(id: string, b: boolean): void;
    resetAll(): Promise<void>;
  };
  ```
Store behaviour: on mount, `openRepository()`, `loadAll()`, seed quotes from `loadQuoteCache()` (these show as Stale until a fresh tick arrives), then subscribe the provider to watchlist ids (resubscribe when the set changes). On each quote: update `quotes`, run `processTick`, persist `changed` rules and new events, push events to `toasts` and `history`. A 1 s interval updates `now` so badges turn Stale without new ticks. On `document.visibilitychange` hidden → `provider.pause()`, visible → `resume()`. Throttle `cacheQuote` to once per instrument per 10 s.

- [ ] **Step 1: Write failing tests** for `processTick`: `only rules for the quote's instrument change`; `returns events for fired rules and the updated rules in changed`; `no change returns empty changed`.
- [ ] **Step 2: Run** `bun test src/state` — Expected: FAIL.
- [ ] **Step 3: Implement** `processTick`, then `app-store.tsx` (React context + `useReducer` or `useState`; no extra state library).
- [ ] **Step 4: Run** `bun test && bun run build` — Expected: all tests PASS; build succeeds.
- [ ] **Step 5: Commit** `git commit -m "Add tick processor and client app store" -- market-watch/src/state`

### Task 8: UI — watchlist, quotes, rules, alerts

**Files:**
- Modify: `market-watch/src/app/layout.tsx`, `market-watch/src/app/page.tsx`, `market-watch/src/app/globals.css`
- Create: `market-watch/src/components/SearchBox.tsx`, `Watchlist.tsx`, `QuoteRow.tsx`, `FeedBadge.tsx`, `RuleEditor.tsx`, `RuleList.tsx`, `AlertToaster.tsx`, `AlertHistory.tsx`, `StatusBar.tsx`, `ResetDataButton.tsx` (all under `src/components/`)

**Interfaces:**
- Consumes: `useAppStore`, `searchInstruments`, `getInstrument`, `formatINR`, `change`, `parseRupees`, `feedBadge`, `alertTitle`, `isAlreadyPast`, `defaultDirection`, `createRule`.

Layout (mobile-first single column; ≥1024 px: watchlist left, selected-instrument detail with rules right):

```
[Market Watch]   Demo market (always open) · Simulated demo feed
[ Search symbol or name…            ]  ← combobox, ↑/↓/Enter, Esc closes
PINNED
 ★ RELIANCE  NSE  ₹2,912.40  ▲ +12.30 (+0.42%)  [Demo] 11:42:05
───────────────────────────────────────────────  ← <hr>
 TCS ...
Alerts for RELIANCE: [+ Add rule]  rule list (pause/resume, edit, delete, re-arm, bookmark)
Alert history
Footer: disclaimer · [Reset local data]
```

Rules for this task:
- `StatusBar` shows `marketStatus.label` and `source`; shows banner `Not saved on this device — your browser blocked local storage.` when `persistent === false`.
- `QuoteRow`: symbol, name (truncated), exchange, price, `▲`/`▼` + signed abs and pct, time (`HH:mm:ss`, IST via `timeZone: "Asia/Kolkata"`), `FeedBadge` text. Stale rows dim the price and badge reads `Stale`. Buttons: pin/unpin (aria-pressed), move up/down, remove, select.
- `RuleEditor` (native `<dialog>`): kind select, direction radio (defaults from `defaultDirection` on kind change, user can override), threshold text input validated with `parseRupees`; shows the inline error text; shows warning `Price is already above this level` / `…below…` when `isAlreadyPast` with the current quote; save disabled while invalid.
- `AlertToaster`: container `role="status" aria-live="polite"`; each toast shows `alertTitle(kind)`, symbol, kind, threshold, observed price, time; dismiss button; auto-dismiss after 8 s; `motion-safe:` slide-in only.
- `ResetDataButton`: asks for confirmation in a `<dialog>` ("Delete watchlist, rules and alert history from this browser?"); calls `resetAll()`.
- First visit with empty watchlist: pre-fill nothing; show empty state `Search above to add instruments.`

- [ ] **Step 1: Build components and page.**
- [ ] **Step 2: Verify build** — Run: `bun run lint && bun test && bun run build` — Expected: no errors.
- [ ] **Step 3: Verify in browser** — Run `bun run dev`; at 360 px and 1280 px widths check: search → add RELIANCE and TCS; pin TCS → it moves above the separator; reload → state persists; add a target rule 0.1% above current price → within a minute one toast titled `Your target or stop loss hit.` appears and the rule shows Fired; it does not fire again; re-arm works; switch tab away 15 s and back → rows show `Stale` then recover; keyboard-only: search, add, pin, open/close rule dialog; no horizontal scroll at 360 px; Reset clears everything.
- [ ] **Step 4: Commit** `git commit -m "Add watchlist, quote, rule and alert UI" -- market-watch/src`

### Task 9: Docs

**Files:**
- Create: `market-watch/README.md`
- Modify: `/Users/nitinmaru/claude-learning/CLAUDE.md`

- [ ] **Step 1:** `README.md`: what it is, `bun install`, `bun run dev`, `bun test`, the demo-feed disclaimer, and how to add a real provider (implement `QuoteProvider`, pass to `AppStoreProvider`; secret-bearing providers need a stateless server relay per `/spec.md` §6.1).
- [ ] **Step 2:** Add a `## market-watch/` section to `CLAUDE.md` stating the folder holds a separate Next.js + Bun app, its commands, the paise rule, the `QuoteProvider` seam, and that domain modules stay React-free and tested with `bun test`. Leave the existing demo-site sections unchanged.
- [ ] **Step 3: Commit** `git commit -m "Document market-watch app" -- market-watch/README.md CLAUDE.md`
