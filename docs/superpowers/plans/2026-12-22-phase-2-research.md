# Phase 2: Research and Insight Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the Phase 2 research features to Market Watch:
- technical indicators;
- a sparkline and range bars on each row;
- a candlestick chart panel;
- market movers;
- a sector heatmap;
- a simple screener with saved screens.

All of it stays on the Demo feed.

**Architecture:**
- **Calculations** live in a new React-free `src/research/` folder, written test-first with `bun test`:
  - indicators;
  - sectors and the research universe;
  - movers;
  - heatmap grouping;
  - the screener;
  - sparkline geometry;
  - chart series building.
- **Market-wide quotes:** the session gains a "market watch" mode. While the Research panel is open, it subscribes to the whole catalog.
- **Saved screens** are stored in `Settings` and travel in backups.
- **The candlestick chart** uses TradingView's `lightweight-charts`, loaded only in the browser.

**Tech Stack:**
- Already in use: Next.js 16.5 (App Router), React 19.3, TypeScript, Tailwind 4.3, Bun 1.5 (`bun test`), idb, zod 4.
- New: `lightweight-charts` 5.4 (Apache-2.0).

**Spec:** `docs/superpowers/plans/2026-12-22-roadmap.md` → "Phase 2: Research and insight", plus the original `spec.md` (the binding rules) and `docs/superpowers/specs/2026-12-22-market-watch-design.md`.

**Branch:**
- Create `phase-2-research` from `phase-1-notes-sharing`. Phase 2 extends Phase 1's `Settings` and backup schema.
- Rebase onto `main` once PR #2 is merged.
- Phase 2 gets its own PR.

## Global Constraints

**Money**
- Prices, thresholds and price bands are integer **paise**. Indicator outputs may be fractional: round with `Math.round` before formatting or comparing them with paise values.
- Format money only in components, with `formatINR` from `src/domain/money.ts`. User price input goes through `parseRupees`.

**Data**
- Market data enters only through `QuoteProvider` (`src/feed/provider.ts`): `subscribe`, `dailyHistory?` and `intraday?`. Nothing in `src/research/` calls the provider.
- Everything simulated stays labelled **Demo**. This applies to every new panel, the chart and the heatmap weights.
- Nothing places orders. The Research copy must not read as advice. Add "Informational only, demo data" to the Research panel.

**Code rules**
- Modules under `src/research/` stay free of React and each has a `*.test.ts`. Write the test first.
- Client components must not read the clock during render. Use `useNow()` and `useQuote()` from `src/state/app-store.tsx`.
- Next 16: read `market-watch/node_modules/next/dist/docs/` before using an unfamiliar API. Use the `docs-explorer` subagent for doc lookups (per `CLAUDE.md`).

**Accessibility**
- Up and down are never shown by colour alone: always add ▲/▼ and a +/− sign.
- Charts and heatmap tiles carry text equivalents (an `aria-label` or visually hidden text).
- No horizontal scroll at 360 px.

**Chart attribution**
- `lightweight-charts` needs attribution. Keep its default `attributionLogo` and add a "Charts by TradingView Lightweight Charts" link in the README tech stack.

**README**
- Every feature updates `market-watch/README.md` in the same PR (per `CLAUDE.md`).

## Review Focus

These cases aren't covered by any test the spec implies. Each line now has a test in the task named.

1. **Duplicate listings.** RELIANCE, TCS and HDFCBANK are listed on both NSE and BSE. Movers, heatmap and screener must count each company once, preferring NSE. Test: `researchUniverse` in Task 2.
2. **Missing quote fields.** A quote with no `volume`, `dayHigh`/`dayLow` or `high52w`/`low52w` (the provider fields are optional) must not crash. It gets skipped or shows "—". Tests: movers in Task 3, `rangePosition` in Task 6 and the screener in Task 5.
3. **Flat or one-point series.** `high === low` (for example the first tick of the day), and sparklines with 0 or 1 points, must not divide by zero or produce `NaN` in SVG paths. Tests in Task 6.
4. **Not enough history for an average.** Fewer than 50 candles: the SMA is `null`, and the "above/below 50-day average" filter excludes the row instead of treating `null` as 0. Tests in Tasks 1 and 5.
5. **Restoring saved screens.** An old backup without `savedScreens` must still import. A backup with a malformed screen must be rejected with the normal "This backup has a problem: …" message. Tests in Task 7.

---

### Task 1: Technical indicators

**Files:**
- Create: `src/research/indicators.ts`
- Test: `src/research/indicators.test.ts`

**Interfaces:**
- Produces:
  - `sma(values: number[], period: number): (number | null)[]`
  - `ema(values: number[], period: number): (number | null)[]`
  - `rsi(values: number[], period?: number /* 14 */): (number | null)[]`
  - `vwap(candles: Pick<Candle, "high" | "low" | "close" | "volume">[]): (number | null)[]`
- Every output is the same length as its input, with `null` until enough data exists. Phase 3 reuses all of these.

- [ ] **Step 1: Write the failing tests.** Values use the classic textbook series `closes = [44.34,44.09,44.15,43.61,44.33,44.83,45.10,45.42,45.84,46.08,45.89,46.03,45.61,46.28,46.28]`.
  - `sma([1,2,3,4,5], 3)` → `[null,null,2,3,4]`
  - `sma([1,2], 3)` → `[null,null]`
  - `sma([], 3)` → `[]`
  - `sma([1,2,3], 0)` throws `RangeError`. Every function throws `RangeError` for a period that isn't a positive integer.
  - `ema([1,2,3,4,5], 3)` → `[null,null,2,3,4]`. The seed is the SMA of the first `period` values, then `k = 2/(period+1)`. Round to 1e-9.
  - `ema([2,4,6,8,12], 3)[4]` → `9`.
  - `rsi(closes, 14)`: the first 14 entries are `null`, and index 14 is ≈ `70.46` (`toBeCloseTo(70.46, 1)`). Wilder smoothing.
  - `rsi([1,2,3,…,16], 14)[14]` → `100` (no losses). `rsi` of a constant series → `50` once defined (no gains and no losses).
  - `vwap([{high:12,low:8,close:10,volume:100},{high:22,low:18,close:20,volume:300}])` → `[10, 17.5]`. It is cumulative typical price `(h+l+c)/3` × volume ÷ cumulative volume. The value is `null` while the cumulative volume is 0.
- [ ] **Step 2: Run the tests and see them fail.** Run `bun test src/research/indicators.test.ts`. Expected: FAIL, "Cannot find module".
- [ ] **Step 3: Implement the four functions in `src/research/indicators.ts`.** Single pass for each; no library.
- [ ] **Step 4: Run the tests and see them pass.** Same command. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "Research: sma, ema, rsi and vwap indicators"`

### Task 2: Sectors and the research universe

**Files:**
- Create: `src/research/universe.ts`
- Modify: `src/data/catalog.ts`
- Test: `src/research/universe.test.ts`, plus an extended `src/data/catalog.test.ts`

**Interfaces:**
- Produces in `catalog.ts`:
  - `type Sector = "Banking" | "Financial services" | "IT" | "Energy" | "FMCG" | "Automobile" | "Metals & mining" | "Pharma & healthcare" | "Infrastructure" | "Consumer" | "Telecom" | "Cement & materials" | "Power"`
  - `sectorOf(id: string): Sector | undefined`. Indices return `undefined`.
- Produces in `universe.ts`:
  - `researchUniverse(instruments?: readonly Instrument[]): Instrument[]`. Equities only, one per symbol, NSE preferred, in catalog order.
  - `SECTORS: readonly Sector[]`, in display order.
- `Instrument` stays unchanged, so share links and backups are unaffected.

- [ ] **Step 1: Write the failing tests.**
  - Every equity in `INSTRUMENTS` has a sector: `INSTRUMENTS.filter(i => i.instrumentType==="equity").every(i => sectorOf(i.id))`.
  - `sectorOf("NSE:NIFTY50")` → `undefined`.
  - `sectorOf("NSE:TCS")` → `"IT"`; `sectorOf("NSE:HDFCBANK")` → `"Banking"`; `sectorOf("BSE:RELIANCE")` → `"Energy"`.
  - `researchUniverse()` contains `NSE:RELIANCE` and not `BSE:RELIANCE`, has no index, and its symbols are unique (Review Focus 1).
  - `researchUniverse([bseOnlyEquity])` keeps the BSE listing when there's no NSE one.
- [ ] **Step 2: Run the tests and see them fail.** Run `bun test src/research/universe.test.ts src/data/catalog.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Add a sector column to the equity rows in `ROWS`. Use the common NSE sector for each company: banks are Banking; BAJFINANCE, BAJAJFINSV, HDFCLIFE and SBILIFE are Financial services; LT and ADANIPORTS are Infrastructure; ADANIENT and GRASIM are Cement & materials; TITAN and TRENT are Consumer; and so on.
  - Expose `sectorOf`, then implement `researchUniverse`.
- [ ] **Step 4: Run the tests and see them pass.** Same command. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "Catalog sectors and the research universe"`

### Task 3: Market movers

**Files:**
- Create: `src/research/movers.ts`
- Test: `src/research/movers.test.ts`

**Interfaces:**
- Consumes: `Quote` and `Instrument` (`src/domain/types.ts`).
- Produces:
  - `changePct(q: Pick<Quote,"price"|"prevClose">): number`. Percent, unrounded; `0` when `prevClose` is 0.
  - `type Mover = { instrument: Instrument; quote: Quote; changePct: number }`
  - `movers(universe: Instrument[], quotes: Readonly<Record<string, Quote>>, limit = 5): { gainers: Mover[]; losers: Mover[]; active: Mover[] }`

- [ ] **Step 1: Write the failing tests.** Fixture: four instruments A–D with quotes, prevClose 10000 each.
  - Prices 10300, 9800, 10100 and 10000 → gainers `[A, C]` (D at 0% is excluded), losers `[B]`.
  - `limit` caps each list.
  - Equal % changes are ordered by `instrument.id` ascending, so the order is stable.
  - `active` is sorted by `volume` descending. Quotes with no `volume` are left out of `active` but still appear in gainers/losers (Review Focus 2).
  - Instruments with no quote are skipped.
  - `changePct({price:10300, prevClose:10000})` → `3`.
- [ ] **Step 2: Run the tests and see them fail.** Run `bun test src/research/movers.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement `movers` and `changePct`.**
- [ ] **Step 4: Run the tests and see them pass.** Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "Research: market movers"`

### Task 4: Sector heatmap data

**Files:**
- Create: `src/research/heatmap.ts`
- Test: `src/research/heatmap.test.ts`

**Interfaces:**
- Consumes: `sectorOf` and `SECTORS` (Task 2), `changePct` (Task 3), `Candle`.
- Produces:
  - `demoWeight(history: Candle[]): number`. The average of `close × volume` over the last 20 candles; `0` for `[]`. This is the Demo stand-in for market cap and is labelled as such in the UI.
  - `type HeatTile = { instrument: Instrument; changePct: number; weight: number }`
  - `type HeatSector = { sector: Sector; changePct: number /* weight-averaged */; tiles: HeatTile[] /* weight desc */ }`
  - `heatmap(universe: Instrument[], quotes: Readonly<Record<string, Quote>>, weights: Readonly<Record<string, number>>): HeatSector[]`. Sectors with no quoted tiles are omitted. Sectors are sorted by total weight, largest first.
  - `heatLevel(changePct: number): -3|-2|-1|0|1|2|3`. Thresholds are ±0.25, ±1 and ±2 percent. Within ±0.25% (inclusive) is `0`.

- [ ] **Step 1: Write the failing tests.**
  - Two IT tiles at +2% (weight 3) and −1% (weight 1) → the sector's `changePct` is `1.25`, and the tiles are ordered by weight.
  - A tile with weight 0 still appears. If every tile in a sector has weight 0, the sector's change is the plain average.
  - `heatLevel(0.2)` → `0`, `heatLevel(-0.25)` → `0`, `heatLevel(0.5)` → `1`, `heatLevel(1.5)` → `2`, `heatLevel(-2.5)` → `-3`.
  - `demoWeight` of two candles `{close:100,volume:10}` and `{close:200,volume:10}` → `1500`.
- [ ] **Step 2: Run the tests and see them fail.** Run `bun test src/research/heatmap.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the tests and see them pass.** Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "Research: sector heatmap grouping"`

### Task 5: Screener

**Files:**
- Create: `src/research/screener.ts`
- Test: `src/research/screener.test.ts`

**Interfaces:**
- Consumes: `sectorOf` (Task 2), `changePct` and `Mover` (Task 3), `sma` (Task 1).
- Produces:
  - `type ScreenFilters = { sectors?: Sector[]; minPrice?: number; maxPrice?: number /* paise */; minChangePct?: number; maxChangePct?: number; near52w?: "high" | "low"; vsSma50?: "above" | "below" }`
  - `NEAR_52W_PCT = 5`. "Near" means within 5% of the 52-week extreme.
  - `sma50(history: Candle[]): number | null`. The last value of `sma(closes, 50)`.
  - `screen(universe: Instrument[], quotes: Readonly<Record<string, Quote>>, filters: ScreenFilters, sma50ById: Readonly<Record<string, number | null>>): Mover[]`. Results are sorted by `changePct` descending; ties by id.
  - `type SavedScreen = { id: string; name: string; filters: ScreenFilters; createdAt: string }`
  - `MAX_SCREENS = 10`
  - `saveScreen(screens: SavedScreen[], name: string, filters: ScreenFilters, id: string, at: string): { ok: true; screens: SavedScreen[] } | { ok: false; error: string }`. The name is trimmed and at most 30 characters. Error copy:
    - "Give the screen a name."
    - "Use 30 characters or fewer."
    - "You can save up to 10 screens."
  - Saving with an existing name (case-insensitive) **replaces** that screen's filters and keeps its id.
  - `deleteScreen(screens: SavedScreen[], id: string): SavedScreen[]`

- [ ] **Step 1: Write the failing tests.**
  - An empty `filters` returns every quoted instrument.
  - `sectors: ["IT"]` keeps only IT.
  - `minPrice`/`maxPrice` are inclusive and in paise.
  - `minChangePct: 1` keeps changes ≥ 1%.
  - `near52w: "high"` keeps price ≥ `high52w × 0.95`. A quote without `high52w` is excluded (Review Focus 2).
  - `vsSma50: "above"` keeps `price > sma50`. An id with a `null` SMA is excluded (Review Focus 4).
  - Filters combine with AND.
  - `sma50` of 49 candles → `null`; of 50 candles with closes 1..50 → `25.5`.
  - `saveScreen`:
    - `"  "` → "Give the screen a name.";
    - a 31-character name → "Use 30 characters or fewer.";
    - an 11th screen → "You can save up to 10 screens.";
    - re-saving "Momentum" as "momentum" replaces it: same id, new filters, length unchanged.
- [ ] **Step 2: Run the tests and see them fail.** Run `bun test src/research/screener.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the tests and see them pass.** Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "Research: screener and saved screens"`

### Task 6: Sparkline and range geometry

**Files:**
- Create: `src/research/sparkline.ts`
- Test: `src/research/sparkline.test.ts`

**Interfaces:**
- Produces:
  - `rangePosition(value: number, low?: number, high?: number): number | null`. Clamped to 0..1. Returns `null` when `low` or `high` is missing. Returns `0.5` when `high === low`.
  - `sparklinePath(prices: number[], width: number, height: number): string`. An SVG path `d` string: `M` followed by `L` points, with x spread evenly and y inverted (the highest price at y=0). Coordinates are rounded to 2 decimals. `""` for fewer than 2 points. A flat series draws a horizontal line at `height/2`.

- [ ] **Step 1: Write the failing tests.**
  - `rangePosition(150, 100, 200)` → `0.5`.
  - `rangePosition(250, 100, 200)` → `1`.
  - `rangePosition(100, undefined, 200)` → `null`.
  - `rangePosition(100, 100, 100)` → `0.5` (Review Focus 3).
  - `sparklinePath([1,3,2], 100, 20)` → `"M0,20 L50,0 L100,10"`.
  - `sparklinePath([5], 100, 20)` → `""`; `sparklinePath([], …)` → `""`.
  - `sparklinePath([7,7], 100, 20)` → `"M0,10 L100,10"`.
  - No output ever contains `"NaN"`.
- [ ] **Step 2: Run the tests and see them fail.** Run `bun test src/research/sparkline.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the tests and see them pass.** Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "Research: sparkline and range-bar geometry"`

### Task 7: Saved screens in storage, backup and session; market-watch mode

**Files:**
- Modify:
  - `src/storage/types.ts`: `Settings` gains `savedScreens?: SavedScreen[]`.
  - `src/backup/schema.ts`: a `screenFiltersSchema` and `savedScreenSchema`, added to `settings`.
  - `src/state/session.ts`
  - `src/state/app-store.tsx`: add the new actions to `ACTIONS`.
- Test: `src/backup/backup.test.ts`, `src/state/session.test.ts`

**Interfaces:**
- Consumes: `saveScreen` and `deleteScreen` (Task 5), `INSTRUMENTS` (`src/data/catalog.ts`).
- Produces new session members:
  - state `screens: SavedScreen[]`;
  - `saveScreen(name: string, filters: ScreenFilters): ActionResult`;
  - `deleteScreen(id: string): void`;
  - `setMarketWatch(on: boolean): void`.
- How they work:
  - `settings()` includes `savedScreens`, and `show(data)` reads it (default `[]`).
  - `setMarketWatch(true)` makes `syncFeed` subscribe to `watchedIds(lists) ∪ INSTRUMENTS ids`. `false` goes back to the watched lists only. The flag isn't persisted.
  - `exportData`, `importData` and `resetAll` carry and clear `screens` like the other settings.
- The schema stays at `BACKUP_VERSION = 1`, because the new field is optional.

- [ ] **Step 1: Write the failing tests.**
  - Backup:
    - a backup with no `savedScreens` parses, and its settings have no screens (Review Focus 5);
    - a backup whose screen has `filters.minPrice: "abc"` fails with an error starting "This backup has a problem:";
    - a valid screen survives `buildBackup` → `parseBackup`.
  - Session (use the existing fakes in `session.test.ts`):
    - `saveScreen("Momentum", {minChangePct:1})` → `{ok:true}`. It appears in state, and the repository's settings contain it after a reload.
    - `deleteScreen` removes it.
    - `setMarketWatch(true)`: the fake provider's last subscription contains `NSE:TCS` even though it isn't in any list.
    - `setMarketWatch(false)` goes back to the list ids.
    - A quote for a non-listed instrument updates the quote store only while market watch is on.
    - `resetAll` clears screens.
- [ ] **Step 2: Run the tests and see them fail.** Run `bun test src/backup src/state`. Expected: FAIL on the new tests.
- [ ] **Step 3: Implement.** In `syncFeed`, compute `ids` as the sorted union so `feedKey` stays stable.
- [ ] **Step 4: Run all tests.** `bun test`. Expected: every test passes (136 existing plus the new ones).
- [ ] **Step 5: Commit.** `git commit -m "Saved screens in settings and backups; market-watch subscription mode"`

### Task 8: Sparklines and range bars in watchlist rows

**Files:**
- Create: `src/components/Sparkline.tsx`, `src/components/RangeBar.tsx`
- Modify:
  - `src/state/app-store.tsx`: add `useIntraday(id)` and `useDailyHistory(id)`.
  - `src/components/QuoteRow.tsx`

**Interfaces:**
- Consumes: `sparklinePath` and `rangePosition` (Task 6).
- Produces:
  - `useIntraday(instrumentId: string): IntradayPoint[]`. A `useMemo` over `session.provider.intraday?.(id) ?? []`, keyed on the current `useQuote(id)` object. The provider returns a fresh array on every call, so it must **not** be used as a `useSyncExternalStore` snapshot.
  - `useDailyHistory(instrumentId: string): Candle[]`. Memoized per id.
  - `<Sparkline prices={number[]} up={boolean} label={string} />`. An SVG of 80×24 with `role="img"` and an `aria-label`, for example "TCS today: up 1.20%". Stroke colour from the up/down tokens.
  - `<RangeBar label="Day" | "52 wk" low? high? value />`. A track with a marker positioned by `rangePosition`, and low/high in `formatINR` below it. Renders "—" when the position is `null`. Has visually hidden text such as "Day range ₹x to ₹y, price at 64%".

- [ ] **Step 1: Wire the components into `QuoteRow`.** The sparkline sits beside the price. The two range bars go in a row that wraps under the name.
- [ ] **Step 2: Check.** Run `bunx tsc --noEmit && bun run lint`. Expected: clean.
- [ ] **Step 3: Check in the browser** (`bun run dev`). Each row's sparkline grows on each tick. The range markers move. No overflow at 360 px.
- [ ] **Step 4: Commit.** `git commit -m "Watchlist rows: intraday sparkline and day/52-week range bars"`

### Task 9: Detail chart panel

**Files:**
- Create: `src/research/chart-data.ts` (pure), `src/research/chart-data.test.ts`, `src/components/PriceChart.tsx`
- Modify: `package.json` / `bun.lock` (`bun add lightweight-charts@^5.4`), `src/components/Dashboard.tsx`

**Interfaces:**
- Consumes: `sma` (Task 1), `useDailyHistory`, `useIntraday` and `useQuote` (Task 8).
- Produces:
  - `type ChartRange = "1D" | "1W" | "1M" | "1Y"`
  - `RANGE_DAYS = { "1W": 5, "1M": 21, "1Y": 250 }`
  - `todayCandle(q: Quote): Candle | null`. Built from `open`, `dayHigh`, `dayLow`, `price` and `volume`, dated with the quote's `exchangeTimestamp` in IST (`YYYY-MM-DD`). `null` if any of these is missing.
  - `candleSeries(history: Candle[], today: Candle | null, range: Exclude<ChartRange,"1D">): Candle[]`. The last N candles, ending with `today` when present. `today` replaces a history candle with the same date.
  - `averageSeries(history: Candle[], today: Candle | null, range, period: 20 | 50): { date: string; value: number }[]`. The SMA is computed over the **full** history so the line starts at the left edge, then cut to the range. Null points are dropped.
  - `intradaySeries(points: IntradayPoint[]): { time: number /* UTC seconds */; value: number }[]`. Strictly increasing time; for points in the same second, the last one wins.
  - `<PriceChart instrumentId={string} />`:
    - range tabs (a `role="tablist"` of buttons, default `1M`);
    - a checkbox, "20-day average" on 1W/1M and "50-day average" on 1Y, hidden on 1D;
    - a Demo label;
    - an `aria-label` summary, for example "TCS, 1 month: ₹3,210.00 to ₹3,280.40, +2.19%".

- [ ] **Step 1: Write the failing tests for `chart-data.ts`.**
  - `candleSeries` with 300 history candles, "1M" and a today candle → 21 items, the last being today.
  - A today candle with the same date as the last history candle replaces it.
  - `averageSeries` with 60 candles, "1M", period 20 → 21 points, and the first has a value (not dropped).
  - `intradaySeries` collapses duplicate seconds, keeping the last price.
  - `todayCandle` without `dayHigh` → `null`.
- [ ] **Step 2: Run the tests and see them fail.** Run `bun test src/research/chart-data.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement `chart-data.ts`. Run the tests and see them pass.** Expected: PASS.
- [ ] **Step 4: Implement `PriceChart`.**
  - Load the library inside `useEffect` with `await import("lightweight-charts")`, because it touches `window`. Create the chart with `createChart(el, { autoSize: true, … })`.
  - Use the v5 API: `chart.addSeries(CandlestickSeries | LineSeries, opts)`.
  - Prices go to the chart in rupees (`paise / 100`) with `priceFormat: { type: "price", precision: 2, minMove: 0.01 }`.
  - Read colours from CSS variables with `getComputedStyle`.
  - Time labels in IST use `localization.timeFormatter` and `timeScale.tickMarkFormatter`, based on `formatTimeIST` for 1D.
  - On each new quote: `series.update(todayCandle)` (or the latest intraday point). Don't rebuild the chart.
  - Call `chart.remove()` on unmount.
- [ ] **Step 5: Mount `<PriceChart key={selected} instrumentId={selected} />`** in `Dashboard` above `RuleList`. Run `bunx tsc --noEmit && bun run lint && bun run build`. Expected: clean, with no SSR "window is not defined" error.
- [ ] **Step 6: Commit.** `git commit -m "Detail chart panel with range tabs and moving average (lightweight-charts)"`

### Task 10: Research panel (movers, heatmap, screener)

**Files:**
- Create: `src/components/ResearchPanel.tsx`, `src/components/Movers.tsx`, `src/components/Heatmap.tsx`, `src/components/Screener.tsx`
- Modify: `src/components/Dashboard.tsx`, `src/state/app-store.tsx` (`useAllQuotes()`)

**Interfaces:**
- Consumes:
  - `movers` (Task 3);
  - `heatmap`, `heatLevel` and `demoWeight` (Task 4);
  - `screen`, `sma50` and `NEAR_52W_PCT` (Task 5);
  - `researchUniverse`, `SECTORS` and `sectorOf` (Task 2);
  - session `setMarketWatch`, `saveScreen`, `deleteScreen` and `screens` (Task 7);
  - `useDailyHistory` (Task 8).
- Produces:
  - `useAllQuotes(): Readonly<Record<string, Quote>>`. A `useSyncExternalStore` over `quotes.subscribeAll` / `quotes.getAll`, which is already a stable snapshot.
  - `<ResearchPanel />`:
    - a `<details>` "Research (demo data)", closed by default;
    - while open, it calls `setMarketWatch(true)`, and `false` on close or unmount;
    - inside are tabs: Movers | Heatmap | Screener.
- Each component:
  - **Movers:** three lists (Top gainers, Top losers, Most active) of 5. Each row shows the symbol, the price and a signed % with ▲/▼. Clicking a row selects that instrument when it's in the active list; otherwise it offers "+ Add" (uses `add`).
  - **Heatmap:** sector blocks, each showing its weighted %. Inside, the tiles' `flex-grow` is set to the weight (minimum 1). The tile colour class comes from `heatLevel`, with 7 tokens added to `globals.css` (`--heat-n3` … `--heat-p3`) using `color-mix` of the up/down tokens. Each tile's text is the symbol plus the signed %. Caption: "Tile size: average daily traded value (demo)."
  - **Screener:**
    - inputs: sector checkboxes; min/max price as text through `parseRupees`, with an inline error on an invalid value; min/max % change; selects for near 52-week high/low and above/below the 50-day average;
    - a results table with a count;
    - "Save screen" uses `TextPromptDialog` and shows the `saveScreen` error;
    - saved-screen chips apply a screen, and each has a ✕ delete button.
    - The SMA-50 map is built once per mount from `useDailyHistory` for each universe id.

- [ ] **Step 1: Build the components and mount `<ResearchPanel />`** in `Dashboard` between `<main>` and `<footer>`.
- [ ] **Step 2: Check.** Run `bunx tsc --noEmit && bun run lint && bun test && bun run build`. Expected: all clean and passing.
- [ ] **Step 3: Commit.** `git commit -m "Research panel: market movers, sector heatmap and screener"`

### Task 11: README, verification and finish

**Files:**
- Modify: `market-watch/README.md`, and `docs/superpowers/plans/2026-12-22-roadmap.md` (mark Phase 2 as shipped)

- [ ] **Step 1: Ask `docs-explorer` which README sections need updating, then update them** (per `CLAUDE.md`):
  - ✨ Features: new "Research" subsection.
  - 🗺 Guided tour: add steps for the chart, movers, heatmap and screener.
  - 📁 Project structure: `src/research/*` and the new components.
  - 🧰 Tech stack: lightweight-charts plus the attribution link.
  - 🏗 How it works: market-watch mode.
  - 🚧 Roadmap: remove the shipped items from "Planned next"; add limits such as "heatmap weights are demo turnover, not market cap" and "the screener runs only on the ~45-stock demo universe".
- [ ] **Step 2: Full check.** Run `bun test && bunx tsc --noEmit && bun run lint && bun run build`. Expected: all clean.
- [ ] **Step 3: Check in Chrome on the production build** (`bun run build && bun run start --port 3123`):
  - every guided-tour step;
  - chart ranges and the average toggle;
  - the 1D line growing;
  - opening the Research panel ticks every catalog instrument, and closing it stops that;
  - a saved screen surviving a reload and an export/import round trip;
  - no overflow at 360 px (use the iframe check);
  - keyboard-only use of the tabs and screener;
  - no console errors.
- [ ] **Step 4: Commit the README and the roadmap mark.** Then run the final whole-branch review and use superpowers:finishing-a-development-branch. Pushing and opening the PR need the user's OK.
