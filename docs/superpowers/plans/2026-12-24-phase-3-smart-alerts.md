# Phase 3: Smart Alerts Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Alerts on conditions as well as prices: % change, yesterday's high or low, 52-week break, moving-average cross, RSI level and volume spike. Rules gain an expiry, a re-arm cooldown and copy-to-another-stock. Alerts can be grouped through an "All alerts" panel, and created quickly with chips and a chart click.

**Architecture:**
- Every condition reduces to a `{value, level}` pair via a pure `measure()`. The existing crossing evaluator runs on `value − level` instead of the raw price.
- Levels come from a per-instrument, per-day `DayContext` built from `provider.dailyHistory`. The session caches it.
- Stored rules move from flat `{direction, threshold}` to `condition`, using an IndexedDB v4 migration and tolerant backup and share parsers.

**Tech Stack:** Next.js 16 (App Router), React 19, TypeScript, Bun test, idb + fake-indexeddb, zod 4, lightweight-charts 5.4. Nothing new is installed.

**Spec:** approved design `/Users/nitinmaru/.claude/plans/nested-dancing-beaver-of-f024623c-0e9a-4689-978d-310c1284b49f.md`, plus the roadmap's Phase 3 section in `docs/superpowers/plans/2026-12-22-roadmap.md`. All paths below are relative to `market-watch/`.

## Global Constraints

- Prices and thresholds are integer **paise**. Percentages, RSI and multiples may be fractional, and are rounded only when formatted.
- Alert, condition and selector logic is React-free and written test-first with `bun test`.
- Market data enters only through `QuoteProvider`. Simulated data stays labelled "Demo" or "demo data".
- The spec's notification titles are unchanged: `alertTitle(kind)` returns "Your price reminder hit." or "Your target or stop loss hit."
- Client components never read the clock during render. Use `useNow()`.
- No horizontal scroll at 360 px. Up and down are never shown by colour alone.
- `market-watch/README.md` is updated in this branch (root CLAUDE.md).
- Branch `phase-3-smart-alerts` from `main`. Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **A rule saved by Phase 2** (IndexedDB v3, flat `direction`/`threshold`) still exists after the upgrade, as a price condition, with its fired state and its history events kept. Pinned in Task 4.
2. **An old backup file or old share link** (flat levels) still imports or decodes, as price conditions. Pinned in Task 5.
3. **A condition whose data is missing** must never fire and never throw. Examples: no history, fewer than 200 candles for a 200-day average, a quote with no volume, `prevClose` of 0. It keeps no baseline, so it can't fire on the first good reading either. Pinned in Tasks 1–2.
4. **A rule re-armed by its cooldown** needs a fresh crossing. If the price is still past the level, it must not fire again on the next tick. Pinned in Task 2.
5. **"Delete all…" in a filtered All alerts view** deletes only the rules shown, and only after confirmation. Pinned in Tasks 6–7.

---

## File structure

| File | Responsibility |
|---|---|
| `src/alerts/conditions.ts` (new) | `Condition` type, `DayContext`, `buildDayContext`, `measure`, `describeCondition`, `conditionsEqual`. |
| `src/alerts/evaluator.ts` | Crossing evaluation on `value − level`, plus expiry and cooldown re-arming. |
| `src/state/process-tick.ts` | Passes a context lookup to the evaluator. |
| `src/alerts/rules.ts` | Rule helpers on conditions, `copyRule`, `rebasePrice`, `priceFromNow`. |
| `src/alerts/messages.ts` (new) | `describeEvent`, the notification body text. |
| `src/alerts/groups.ts` (new) | `AlertFilter`, `alertFilters`, `selectRules`. |
| `src/alerts/legacy.ts` (new) | `upgradeRule`, `upgradeEvent`: flat shape to condition (used by IDB, backup and share). |
| `src/domain/types.ts` | `AlertRule` and `AlertEvent` shapes. |
| `src/domain/time.ts` | `istDate(at: Date \| string): string` (YYYY-MM-DD in Asia/Kolkata). |
| `src/storage/idb-repository.ts` | v4 migration. |
| `src/backup/schema.ts`, `src/share/snapshot.ts` | Condition schemas; old shapes accepted. |
| `src/state/session.ts`, `src/state/app-store.tsx` | Day-context cache, `setRulesEnabled`, `deleteRules`, `copyRule`. |
| `src/components/RuleEditor.tsx`, `RuleList.tsx`, `AlertToaster.tsx`, `AlertHistory.tsx`, `src/alerts/notify.ts` | Condition UI and text. |
| `src/components/AllAlerts.tsx` (new), `CopyRuleDialog.tsx` (new), `Dashboard.tsx` | Groups panel and copy picker. |
| `src/components/PriceChart.tsx` | Chart click and the "+ Alert at…" button; guard against older timestamps. |

---

### Task 1: Conditions and day context

**Files:**
- Create: `src/alerts/conditions.ts`, `src/alerts/conditions.test.ts`
- Modify: `src/domain/time.ts` (add `istDate`), plus a test in `src/domain/time.test.ts` (create it if missing)

**Interfaces:**
- Consumes:
  - `sma(values, period)` and `rsi(values, 14)` from `src/research/indicators.ts`;
  - `Candle`, `Quote` and `Direction` from `src/domain/types.ts`;
  - `formatINR` from `src/domain/money.ts`.
- Produces:
  ```ts
  export type MaPeriod = 20 | 50 | 200;
  export type Condition =
    | { type: "price"; direction: Direction; threshold: number }
    | { type: "percentChange"; direction: Direction; pct: number }
    | { type: "prevDayBreak"; direction: Direction }
    | { type: "week52Break"; direction: Direction }
    | { type: "maCross"; direction: Direction; period: MaPeriod }
    | { type: "rsiLevel"; direction: Direction; level: number }
    | { type: "volumeSpike"; multiple: number };
  export type ConditionType = Condition["type"];
  export type DayContext = {
    date: string;                 // IST date the context is for
    prevHigh?: number; prevLow?: number;
    high52?: number; low52?: number;
    closes: number[];             // completed closes, oldest first
    sma: Partial<Record<MaPeriod, number>>;
    avgVolume20?: number;
  };
  export const EMPTY_CONTEXT: DayContext; // { date: "", closes: [], sma: {} }
  export function buildDayContext(history: Candle[], date: string): DayContext;
  export function directionOf(c: Condition): Direction;   // volumeSpike → "above"
  export function measure(c: Condition, q: Quote, ctx: DayContext): { value: number; level: number } | null;
  export function describeCondition(c: Condition): string;
  export function conditionsEqual(a: Condition, b: Condition): boolean;
  export function istDate(at: Date | string): string;     // in src/domain/time.ts
  ```

Rules for `buildDayContext`:
- Use only candles whose `date < date`, so a candle dated today is ignored.
- `prevHigh` and `prevLow` come from the last such candle.
- `high52` and `low52` are the max and min over the last 250 candles.
- `sma[p]` is the last SMA value, set only when there are at least `p` candles.
- `avgVolume20` is the mean of the last 20 candles' volumes, set only when there are at least 20 candles and the mean is greater than 0.

`measure` values:

| type | value | level | null when |
|---|---|---|---|
| price | `q.price` | `threshold` | never |
| percentChange | `(price − prevClose) / prevClose × 100` | `pct` | `prevClose <= 0` |
| prevDayBreak | `price` | `prevHigh` (above) or `prevLow` (below) | that level is missing |
| week52Break | `price` | `high52` (above) or `low52` (below) | missing |
| maCross | `price` | `sma[period]` | missing |
| rsiLevel | last of `rsi([...closes, price], 14)` | `level` | fewer than 15 closes, or a null result |
| volumeSpike | `q.volume / avgVolume20` | `multiple` | `q.volume` is undefined or `avgVolume20` is missing |

`describeCondition` copy (exact strings):
- price: "goes at or above ₹1,500.00" / "goes at or below ₹1,500.00"
- percentChange: "rises 2% or more from previous close" / "falls 2% or more from previous close" (use `Math.abs(pct)`; up to 2 decimals with trailing zeros dropped)
- prevDayBreak: "breaks above yesterday's high" / "breaks below yesterday's low"
- week52Break: "breaks above its 52-week high" / "breaks below its 52-week low"
- maCross: "crosses above its 50-day average" / "crosses below its 50-day average"
- rsiLevel: "RSI(14) rises to 70 or above" / "RSI(14) falls to 30 or below"
- volumeSpike: "volume reaches 2× its 20-day average"

- [ ] **Step 1: Write the failing tests** in `conditions.test.ts`. Use 60 synthetic candles dated `2026-10-01`… with close `100_00 + i*10`, high = close+50, low = close−50 and volume 1000. Add one extra candle dated `TODAY = "2026-12-24"`.
  - `buildDayContext ignores today's candle and reads yesterday's high/low`: `prevHigh` equals candle 59's high and `closes.length === 60`.
  - `sma only for periods with enough candles`: `ctx.sma[20]` and `ctx.sma[50]` are defined; `ctx.sma[200]` is undefined.
  - `measure price`: `{value: q.price, level: threshold}`.
  - `measure percentChange`: with price 10_300 and prevClose 10_000, value is 3; with prevClose 0, the result is `null`.
  - `measure volumeSpike`: with volume 2500 and an average of 1000, the result is `{value: 2.5, level: 2}`; with no volume, `null`.
  - `measure maCross 200 is null with 60 candles`.
  - `measure rsiLevel uses closes plus the live price`: the value is between 0 and 100 and equals `rsi([...closes, price])` at its last index; with 10 closes, `null`.
  - `measure with EMPTY_CONTEXT is null for every non-price, non-percent type`.
  - `describeCondition copy`: one `expect` per row of the copy list above.
  - `conditionsEqual`: two price conditions with the same direction and threshold give true; changing the threshold gives false; a different type gives false.
  - `istDate`: `"2026-12-23T19:00:00Z"` gives `"2026-12-24"` (IST is UTC+5:30).
- [ ] **Step 2: Run `bun test src/alerts/conditions.test.ts src/domain/time.test.ts`.** Expected: FAIL, the module is not found.
- [ ] **Step 3: Implement the interfaces above** in `src/alerts/conditions.ts`, and `istDate` in `src/domain/time.ts`.
  - `istDate` uses `Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" })`.
  - `chart-data.ts` `todayCandle` should switch to `istDate` too, so there is one implementation.
- [ ] **Step 4: Run the same command.** Expected: PASS. Then run `bun test`: all pass.
- [ ] **Step 5: Commit:** "Alert conditions: measure, day context and descriptions".

### Task 2: Evaluator: conditions, expiry and cooldown re-arming

**Files:**
- Modify: `src/domain/types.ts`, `src/alerts/evaluator.ts`, `src/state/process-tick.ts`, and their tests `src/alerts/evaluator.test.ts` and `src/state/process-tick.test.ts`

**Interfaces:**
- Consumes: Task 1's `Condition`, `DayContext`, `EMPTY_CONTEXT`, `measure`, `directionOf` and `istDate`.
- Produces:
  ```ts
  // types.ts
  export type RepeatMinutes = 5 | 15 | 60 | 1440;
  export type AlertRule = {
    id: string; instrumentId: string; kind: RuleKind; condition: Condition;
    enabled: boolean; bookmarked: boolean; createdAt: string;
    validUntil?: string;                       // YYYY-MM-DD, IST, inclusive
    repeat?: { cooldownMinutes: RepeatMinutes };
    lastObserved?: { diff: number; at: string };
    firedAt?: string;
  };
  export type AlertEvent = { id: string; ruleId: string; instrumentId: string; kind: RuleKind;
    condition: Condition; value: number; level: number; price: number; at: string };
  // evaluator.ts
  export function isExpired(rule: AlertRule, now: Date): boolean;      // validUntil < istDate(now)
  export function rearmsAt(rule: AlertRule): Date | undefined;         // firedAt + cooldown, if repeat
  export function evaluateRule(rule: AlertRule, q: Quote, now: Date, ctx: DayContext): { rule: AlertRule; event?: AlertEvent };
  // process-tick.ts
  export function processTick(rules: AlertRule[], q: Quote, now: Date, ctxFor: (id: string) => DayContext): { rules: AlertRule[]; changed: AlertRule[]; events: AlertEvent[] };
  ```

`evaluateRule` works in this order:
1. Return the rule unchanged if the instrument differs, the rule is disabled, it has expired, or the quote is stale.
2. If `firedAt` is set: when `repeat` is set and `now >= rearmsAt`, continue with `firedAt` and `lastObserved` cleared. Otherwise return unchanged.
3. Call `m = measure(...)`. If it's `null`, return the rule with `lastObserved: undefined`, so no baseline survives a data gap. Return the same object if it was already undefined.
4. Set `diff = m.value − m.level`. With no baseline, store `{diff, at}`.
5. Crossing above: `prev < 0 && diff >= 0`. Crossing below: `prev > 0 && diff <= 0`.

- [ ] **Step 1: Rewrite the existing evaluator and process-tick tests** for the new shape. Price rules become `condition: {type:"price", …}`, and every call passes `EMPTY_CONTEXT` or `() => EMPTY_CONTEXT`. Keep every existing case: first reading sets the baseline, stale is ignored, fires once, an exact touch counts.
- [ ] **Step 2: Add the new tests:**
  - `percentChange fires when change crosses 2%`: prevClose 10_000, prices 10_150 then 10_210, one event with `value ≈ 2.1` and `level 2`.
  - `maCross uses the context level`: a ctx with `sma[50] = 10_000`, prices 9_990 then 10_005, fires.
  - `missing data never fires and drops the baseline`: a volumeSpike quote with no volume leaves `lastObserved` undefined. A next quote with volume over the level sets only a baseline, with no event.
  - `expired rule is skipped`: `validUntil "2026-12-23"`, now `2026-12-24T05:00Z`, a crossing → no event and the same rule object.
  - `validUntil today still fires`.
  - `cooldown re-arm needs a fresh crossing`:
    - a price-above rule fired at T0 with a 5-minute repeat;
    - at T0+4m, a crossing gives no event;
    - at T0+6m, with the price still above, the result has `firedAt` undefined, a baseline set and no event;
    - a dip below then a rise above fires again.
  - `fired rule without repeat stays fired`.
  - `processTick passes ctxFor(q.instrumentId)`: a spy records the ids it was called with.
- [ ] **Step 3: Run `bun test src/alerts/evaluator.test.ts src/state/process-tick.test.ts`.** Expected: FAIL, because the types and the arity don't match yet.
- [ ] **Step 4: Implement** the types and both functions. In `session.ts`, temporarily pass `() => EMPTY_CONTEXT` so the build type-checks. Task 6 replaces it.
- [ ] **Step 5: Run the tests,** then `bunx tsc --noEmit`. Expected: these tests pass. Type errors will remain in files Tasks 3–5 and 8–9 own.
  - **Ruling allowed:** to keep the suite runnable, Task 2 may make the smallest edits needed to `rules.ts`, `notify.ts` and the components so they compile, such as reading `rule.condition`. The real rework stays in later tasks. `bun test` must pass at the end of the task.
- [ ] **Step 6: Commit:** "Evaluator on conditions with expiry and cooldown re-arm".

### Task 3: Rule helpers, copy and quick levels

**Files:**
- Modify: `src/alerts/rules.ts`, `src/alerts/rules.test.ts`
- Create: `src/alerts/legacy.ts`, `src/alerts/legacy.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export function createRule(input: { instrumentId: string; kind: RuleKind; condition: Condition; validUntil?: string; repeat?: AlertRule["repeat"] }, now: string, id?: string): AlertRule;
  export function defaultDirection(kind: RuleKind): Direction;           // unchanged
  export function isAlreadyPast(c: Condition, q: Quote, ctx: DayContext): boolean; // false when measure is null
  export function applyRuleEdit(live: AlertRule, edit: Pick<AlertRule, "kind" | "condition" | "validUntil" | "repeat">): AlertRule; // keeps firedAt only if conditionsEqual
  export function priceFromNow(price: number, pct: number): number;      // Math.round(price * (1 + pct/100)), paise
  export function rebasePrice(c: Extract<Condition, {type:"price"}>, fromPrice: number, toPrice: number): Extract<Condition, {type:"price"}>; // same % distance, rounded paise
  export function copyRule(rule: AlertRule, toInstrumentId: string, now: string, id?: string): AlertRule; // new id/createdAt, not fired, no baseline, same kind/condition/validUntil/repeat, bookmarked false
  // legacy.ts
  export function upgradeRule(x: unknown): unknown;   // {direction, threshold, …} without condition → {…, condition:{type:"price",direction,threshold}}; others unchanged
  export function upgradeEvent(x: unknown): unknown;  // flat event → condition price + value = price, level = threshold
  ```
- [ ] **Step 1: Write the failing tests:**
  - `priceFromNow(150000, 5) === 157500` and `priceFromNow(333, 5) === 350` (rounded).
  - `rebasePrice`: a level 10% above 1000_00 moved to 2000_00 gives threshold 2200_00 with the same direction.
  - `copyRule`: a new id, the target instrument, `firedAt` and `lastObserved` undefined, and the condition deep-equal to the original.
  - `applyRuleEdit` keeps `firedAt` when only `validUntil` changes, and drops it when the condition changes.
  - `isAlreadyPast` is true for a price-above rule when the price is ≥ the threshold, and false when `measure` returns null.
  - `upgradeRule` keeps the id and `firedAt` and maps to a price condition, without leftover `direction` or `threshold` keys. An already-new rule is returned unchanged (`toBe`). Non-objects pass through.
  - `upgradeEvent`: `{direction:"above", threshold:100, price:120}` becomes `condition` price, `value 120`, `level 100`.
- [ ] **Step 2: Run `bun test src/alerts/rules.test.ts src/alerts/legacy.test.ts`.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run them,** then `bun test`. Expected: all pass.
- [ ] **Step 5: Commit:** "Rule helpers on conditions; copy, rebase and legacy upgrade".

### Task 4: IndexedDB v4 migration

**Files:**
- Modify: `src/storage/idb-repository.ts`, `src/storage/migration.test.ts`

**Interfaces:**
- Consumes: `upgradeRule` and `upgradeEvent` from Task 3.
- Produces: `SCHEMA_VERSION === 4`.
- [ ] **Step 1: Write the failing tests:**
  - Change `schema is version 3` to 4.
  - Add `version-3 database: flat rules and events become price conditions`:
    - seed a v3 database (stores as v3 leaves them) with one flat rule that has `firedAt` set, and one flat history event;
    - open it with `openRepository`;
    - `load()` returns the rule with `condition {type:"price",direction:"above",threshold:100}` and the same `firedAt`, and the event with `condition`, `value` and `level`.
  - Update the existing v1 and v2 seeds so their assertions expect the condition shape, because they now run through `case 3` too.
- [ ] **Step 2: Run `bun test src/storage/migration.test.ts`.** Expected: FAIL.
- [ ] **Step 3: Implement `case 3`:** open a cursor over `rules` and `history`, and `cursor.update(upgradeRule(value))` (or `upgradeEvent`) for each record. Set `SCHEMA_VERSION = 4`.
- [ ] **Step 4: Run, then run `bun test`.** Expected: all pass.
- [ ] **Step 5: Commit:** "IndexedDB v4: migrate rules and history to conditions".

### Task 5: Backup and share schemas

**Files:**
- Modify: `src/backup/schema.ts`, `src/backup/backup.ts`, `src/backup/backup.test.ts`, `src/share/snapshot.ts`, `src/share/snapshot.test.ts`, `src/state/session.ts` (only the `SharedLevel` type)

**Interfaces:**
- Produces:
  - `conditionSchema`: a `z.discriminatedUnion("type", …)` with these bounds:
    - `threshold` uses `paise`;
    - `pct` is finite, between −100 and 10000, and not 0;
    - `level` is between 1 and 99;
    - `multiple` is between 1.1 and 20;
    - `period` is `z.union([z.literal(20), z.literal(50), z.literal(200)])`.
  - `ruleSchema` = `z.preprocess(upgradeRule, z.object({ …, condition: conditionSchema, validUntil: date YYYY-MM-DD optional, repeat: { cooldownMinutes: 5|15|60|1440 } optional }))`.
  - `eventSchema` is the same, with `upgradeEvent`.
  - `levelSchema` = `z.preprocess(upgradeRule, { instrumentId, kind, condition })`.
  - `SharedLevel = { instrumentId; kind; condition: Condition }`.
  - `BACKUP_VERSION = 2` and `SNAPSHOT_VERSION = 2`. Files and links at versions 1 and 2 are both accepted.
- [ ] **Step 1: Write the failing tests:**
  - `backup.test.ts`:
    - `v1 backup with flat rules imports as price conditions`;
    - `rsi level 150 is rejected with "This backup has a problem: rules.0.condition.level…"`;
    - `round-trips every condition type plus validUntil and repeat`;
    - `export writes version 2`.
  - `snapshot.test.ts`:
    - `old v1 link with flat levels decodes to price conditions`;
    - `buildSnapshot carries non-price conditions`;
    - `a level with an unknown condition type is rejected`.
- [ ] **Step 2: Run `bun test src/backup src/share`.** Expected: FAIL.
- [ ] **Step 3: Implement.** `buildSnapshot` maps rules to `{instrumentId, kind, condition}`.
- [ ] **Step 4: Run, then run `bun test`.** Expected: all pass.
- [ ] **Step 5: Commit:** "Backup and share links carry alert conditions; old files and links still load".

### Task 6: Session: day-context cache and bulk actions

**Files:**
- Modify: `src/state/session.ts`, `src/state/app-store.tsx` (`ACTIONS`), `src/state/session.test.ts`

**Interfaces:**
- Consumes: `buildDayContext` and `istDate` (Task 1), `processTick` (Task 2), `copyRule` (Task 3).
- Produces these session actions, all no-ops before `ready` or during a reset:
  - `setRulesEnabled(ids: string[], enabled: boolean): void`. Each rule goes through `setRuleEnabled`, and only rules that actually change are saved.
  - `deleteRules(ids: string[]): void`. This also deletes each rule's note.
  - `copyRule(id: string, toInstrumentId: string): string | undefined`. It returns the new id. A copy to the same instrument returns `undefined`.
  - Context: `ctxFor(id: string): DayContext` is exposed on the `Session` object (not in `ACTIONS`). It is a read, not an action, and Task 8's `useDayContext` uses it. It returns the cached `DayContext` when `cached.date === istDate(now())`. Otherwise it rebuilds it from `provider.dailyHistory?.(id) ?? []`, or uses `EMPTY_CONTEXT` when the provider has no history.
  - Add all three actions to `ACTIONS` in `app-store.tsx`.
- [ ] **Step 1: Write the failing session tests:**
  - `a percent-change rule fires through the session`: a fake provider has `dailyHistory`; push quotes crossing 2%; expect one history event.
  - `day context is built once per instrument per day`: count `dailyHistory` calls across 5 quotes, expecting 1. After the injected clock moves to the next IST day, expect 2.
  - `setRulesEnabled pauses only the given ids and persists them`: reload, and check the states.
  - `deleteRules removes only the given ids and their notes`.
  - `copyRule creates a rule on the target instrument that survives reload`.
  - `bulk actions before ready do nothing`.
- [ ] **Step 2: Run `bun test src/state/session.test.ts`.** Expected: FAIL.
- [ ] **Step 3: Implement.** Remove the temporary `() => EMPTY_CONTEXT` from Task 2.
- [ ] **Step 4: Run, then run `bun test`.** Expected: all pass.
- [ ] **Step 5: Commit:** "Session: day context for condition alerts; bulk pause, delete and copy".

### Task 7: Groups selector

**Files:**
- Create: `src/alerts/groups.ts`, `src/alerts/groups.test.ts`

**Interfaces:**
- Consumes: `Watchlist`, `allTags` (`src/watchlist/tags.ts`), `sectorOf` and `SECTORS` (catalog and research universe).
- Produces:
  ```ts
  export type AlertFilter = { kind: "all" } | { kind: "list"; listId: string } | { kind: "tag"; tag: string } | { kind: "sector"; sector: Sector };
  export function alertFilters(rules: AlertRule[], lists: Watchlist[]): { filter: AlertFilter; label: string; count: number }[]; // "All", then lists, tags (#tag), sectors (in SECTORS order) that match ≥1 rule
  export function selectRules(rules: AlertRule[], lists: Watchlist[], f: AlertFilter): AlertRule[]; // stable order: symbol, then createdAt
  ```
- [ ] **Step 1: Write the failing tests:**
  - `tag filter selects rules whose instrument carries the tag in any list`;
  - `list filter selects rules for that list's instruments`;
  - `sector filter excludes indices`, using `sectorOf` returning undefined;
  - `filters with zero matches are not offered`;
  - `selectRules never returns rules outside the filter`, checked with a mix of instruments.
- [ ] **Step 2: Run `bun test src/alerts/groups.test.ts`.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run, then run `bun test`.** Expected: all pass.
- [ ] **Step 5: Commit:** "Alert groups: filter alerts by list, tag or sector".

### Task 8: RuleEditor: condition picker, chips, expiry and repeat

**Files:**
- Modify: `src/components/RuleEditor.tsx`
- Create: `src/alerts/rule-form.ts`, `src/alerts/rule-form.test.ts`. This holds the form's parsing, so the component stays thin, as `screen-form.ts` does for the screener.

**Interfaces:**
- Produces:
  ```ts
  export type RuleForm = { kind: RuleKind; type: ConditionType; direction: Direction; price: string; pct: string; period: MaPeriod; level: string; multiple: string; validUntil: string; repeat: "" | `${RepeatMinutes}` };
  export function formFromRule(r: AlertRule | undefined, defaults?: Partial<RuleForm>): RuleForm;
  export function readRuleForm(f: RuleForm, today: string): { ok: true; value: Pick<AlertRule, "kind" | "condition" | "validUntil" | "repeat"> } | { ok: false; errors: Partial<Record<keyof RuleForm, string>> };
  export const CONDITION_LABEL: Record<ConditionType, string>; // Price, % change, Yesterday's high/low, 52-week high/low, Moving average, RSI, Volume spike
  ```
- Errors (exact copy):
  - Price: the existing `parseRupees` message.
  - pct: "Enter a percentage like 2 or 2.5".
  - level: "Enter a number from 1 to 99".
  - multiple: "Enter a multiple from 1.1 to 20".
  - validUntil before today: "Pick today or a later date".
- `percentChange` stores `pct` signed by direction: the user types 2, and "below" gives −2.
- `RuleEditor` gains a `defaults?: Partial<RuleForm>` prop, used by the chart click (Task 11) and copy (Task 9).
- [ ] **Step 1: Write the failing `rule-form.test.ts`:** a round trip of each condition type through `formFromRule`/`readRuleForm`; each error message above; the % below direction stored negative; an empty `validUntil` and repeat left out of the value.
- [ ] **Step 2: Run `bun test src/alerts/rule-form.test.ts`.** Expected: FAIL.
- [ ] **Step 3: Implement `rule-form.ts`, then rebuild `RuleEditor`:**
  - a "Condition" select with the fields for the chosen type;
  - direction radios labelled by condition, for example "Rises" / "Falls" for % change and "Above" / "Below" otherwise, with none for a volume spike;
  - chips "+5%", "−5%", "+10%", "−10% from now", which set Price to `priceFromNow`;
  - chips "±2%" and "±5%" for % change;
  - an optional "Valid until" date and a "Repeat after" select (Off, 5 min, 15 min, 1 hour, Next day);
  - the "already past" warning through `isAlreadyPast(condition, quote, ctx)`, with `ctx` from a new `useDayContext(id)` hook in `app-store.tsx` that reads `session.ctxFor`;
  - Save disabled while there are errors.
  
  Chips are `<button type="button">` with an `aria-label` such as "Set price 5% above now".
- [ ] **Step 4: Run `bun test && bunx tsc --noEmit && bun run lint`.** Expected: clean.
- [ ] **Step 5: Commit:** "Alert editor: conditions, quick % chips, expiry and repeat".

### Task 9: Alert text everywhere, and Copy to…

**Files:**
- Create: `src/alerts/messages.ts`, `src/alerts/messages.test.ts`, `src/components/CopyRuleDialog.tsx`
- Modify: `src/alerts/notify.ts` (and its test), `src/components/RuleList.tsx`, `AlertToaster.tsx`, `AlertHistory.tsx`

**Interfaces:**
- Produces: `describeEvent(e: AlertEvent): string`. It returns `"<SYMBOL> <verb phrase> · observed ₹X (demo data)"`, with these verb phrases:
  - price: "reached ₹1,500.00";
  - percentChange: "rose 2.1% from previous close" or "fell 3.4%…";
  - prevDayBreak: "broke above yesterday's high (₹…)";
  - week52Break: "broke above its 52-week high (₹…)";
  - maCross: "crossed above its 50-day average (₹…)";
  - rsiLevel: "RSI(14) reached 71.3";
  - volumeSpike: "volume reached 2.4× its 20-day average".
  
  Numbers show 1 decimal place. ₹ levels are rounded to paise before `formatINR`.
- `notificationFor(e)` keeps `title: alertTitle(e.kind)` and uses `body: describeEvent(e)`.
- [ ] **Step 1: Write the failing tests:** `messages.test.ts` has one test per condition type with the exact strings above. `notify.test.ts` checks that the body equals `describeEvent` and that the title is unchanged.
- [ ] **Step 2: Run `bun test src/alerts`.** Expected: FAIL.
- [ ] **Step 3: Implement the UI:**
  - `RuleList` rows show `KIND_LABEL` plus `describeCondition`, and a status that comes from `useNow()`:
    - "Watching";
    - "Paused";
    - "Expired";
    - "Fired 10:42 IST · re-arms 10:57";
    - "Fired 10:42 IST";
    - "until 31 Dec" when `validUntil` is set.
  - A "Copy to…" button opens `CopyRuleDialog`, a `<dialog>` with an instrument search that uses `searchInstruments`.
    - For a non-price condition, picking a stock calls `session.copyRule` and closes the dialog.
    - For a price condition, it opens `RuleEditor` for the target instrument with `defaults` from `rebasePrice`.
    - Focus returns with `useReturnFocus`.
  - The toaster and history use `describeEvent`.
- [ ] **Step 4: Run `bun test && bunx tsc --noEmit && bun run lint`.** Expected: clean.
- [ ] **Step 5: Commit:** "Condition wording in alerts, toasts, history and notifications; Copy to…".

### Task 10: All alerts panel

**Files:**
- Create: `src/components/AllAlerts.tsx`
- Modify: `src/components/Dashboard.tsx`

**Interfaces:**
- Consumes: `alertFilters` and `selectRules` (Task 7), and `setRulesEnabled`, `deleteRules` and `rearm` (Task 6).
- The panel is a `<details>` titled "All alerts (N)", placed directly before the Research panel.
  - Filter chips are `aria-pressed` buttons.
  - The rows show symbol, kind and `describeCondition`, plus the status. Clicking the symbol selects the instrument (`onSelect`).
  - Bulk buttons apply to the filtered rows: "Pause all (n)", "Resume all (n)", "Delete all (n)…".
  - Delete uses `ConfirmDialog` with the title "Delete n alerts?" and a detail line naming the filter, ending "This can't be undone."
  - The count in the result is announced in an `aria-live` region only when the filter changes, the same pattern as the Phase 2 screener fix.
- [ ] **Step 1: Build the component.** Its logic is already tested in Task 7.
- [ ] **Step 2: Run `bunx tsc --noEmit && bun run lint && bun test`.** Expected: clean.
- [ ] **Step 3: Commit:** "All alerts panel: filter by list, tag or sector with bulk actions".

### Task 11: Alerts from the chart

**Files:**
- Modify: `src/components/PriceChart.tsx`, `src/research/chart-data.ts`, `src/research/chart-data.test.ts`

**Interfaces:**
- Produces: `isNewer(time: number | string, last: number | string | undefined): boolean` in `chart-data.ts`. It compares numbers, or YYYY-MM-DD strings, and returns true when `last` is undefined.
- [ ] **Step 1: Write the failing test:** `isNewer` with numbers, date strings, an equal value (true, because `update` accepts the same time) and an older value (false).
- [ ] **Step 2: Run `bun test src/research/chart-data.test.ts`.** Expected: FAIL.
- [ ] **Step 3: Implement:**
  - Live updates call `series.update` only when `isNewer(...)`.
  - `chart.subscribeClick(p)`: when `p.point` exists, read `price = series.coordinateToPrice(p.point.y)` (in rupees). If it isn't null, open `RuleEditor` with defaults `{type:"price", price: price.toFixed(2), direction: price >= current ? "above" : "below"}`.
  - Unsubscribe in the cleanup.
  - Add a visible button "+ Alert at ₹<current>" next to the range tabs that opens the same editor.
  - Add a caption: "Tip: click the chart to set an alert at that price."
- [ ] **Step 4: Run `bun test && bunx tsc --noEmit && bun run lint`.** Expected: clean.
- [ ] **Step 5: Commit:** "Set an alert by clicking the chart; ignore out-of-order chart updates".

### Task 12: Docs, full checks, browser pass

**Files:**
- Modify: `market-watch/README.md`, `docs/superpowers/plans/2026-12-22-roadmap.md`

- [ ] **Step 1: Ask `docs-explorer`** which README sections need updating for this plan's features, then update them:
  - **Features:** smart alerts, expiry and repeat, All alerts and groups, Copy to…, chart alerts.
  - **Guided tour:** add steps.
  - **Project structure:** the new files.
  - **How it works / Key concepts:** the condition → measure → crossing flow, the day context, IndexedDB v4.
  - **Testing:** counts and table rows.
  - **Limitations:**
    - levels use completed demo candles;
    - RSI uses the last 250 days;
    - alerts are checked only for instruments the feed follows;
    - re-arming happens on the next tick after the cooldown.
  - **Planned next:** remove the smarter-alerts line.
  - **Exercise:** add a condition type.
- [ ] **Step 2: In the roadmap,** add a Phase 3 status line, "built on branch `phase-3-smart-alerts`", with these deviations:
  - "day high/low breaks" became yesterday's high/low;
  - groups are views over lists, tags and sectors;
  - the migration is v4.
- [ ] **Step 3: Run `cd market-watch && bun test && bunx tsc --noEmit && bun run lint && bun run build`.** Expected: 0 fail, no type or lint errors, "✓ Compiled successfully".
- [ ] **Step 4: Browser pass** on `bun run build && bun run start --port 3123`:
  - one alert of each type;
  - a % change alert fires on the demo feed;
  - the +5% chip;
  - a chart click opens a pre-filled editor;
  - Copy to… from TCS to INFY;
  - All alerts → tag filter → Pause all;
  - export → reset → import keeps the conditions;
  - no sideways scroll at 360 px;
  - keyboard only;
  - no console errors from the app.
  
  Stop the server and close the tab afterwards.
- [ ] **Step 5: Commit:** "README and roadmap: Phase 3 smart alerts".
