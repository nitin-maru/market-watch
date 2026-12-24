import type { AlertRule, Direction, Quote, RuleKind } from "@/domain/types";
import { conditionsEqual, directionOf, measure, type Condition, type DayContext } from "./conditions";

type PriceCondition = Extract<Condition, { type: "price" }>;
type RuleOptions = Pick<AlertRule, "validUntil" | "repeat">;

/** Drop optional fields that are undefined, so stored rules stay tidy. */
function options(o: RuleOptions): RuleOptions {
  const out: RuleOptions = {};
  if (o.validUntil) out.validUntil = o.validUntil;
  if (o.repeat) out.repeat = { ...o.repeat };
  return out;
}

export function createRule(
  input: { instrumentId: string; kind: RuleKind; condition: Condition } & RuleOptions,
  now: string,
  id: string = crypto.randomUUID(),
): AlertRule {
  const { instrumentId, kind, condition } = input;
  return { id, instrumentId, kind, condition: { ...condition }, enabled: true, bookmarked: false, createdAt: now, ...options(input) };
}

export function defaultDirection(kind: RuleKind): Direction {
  return kind === "stopLoss" ? "below" : "above";
}

/** Toggling clears the baseline so crossings that happened while paused never fire. */
export function setRuleEnabled(rule: AlertRule, enabled: boolean): AlertRule {
  return { ...rule, enabled, lastObserved: undefined };
}

export function rearmRule(rule: AlertRule): AlertRule {
  return { ...rule, firedAt: undefined, lastObserved: undefined };
}

/** The condition is already met now (so it fires only on the next crossing). False when there's no data. */
export function isAlreadyPast(c: Condition, q: Quote, ctx: DayContext): boolean {
  const m = measure(c, q, ctx);
  if (!m) return false;
  return directionOf(c) === "above" ? m.value >= m.level : m.value <= m.level;
}

export function alertTitle(kind: RuleKind): string {
  return kind === "reminder" ? "Your price reminder hit." : "Your target or stop loss hit.";
}

/**
 * Apply an editor's changes to the live rule (not the editor's stale copy).
 * The fired state survives only if the condition itself is unchanged.
 */
export function applyRuleEdit(live: AlertRule, edit: Pick<AlertRule, "kind" | "condition"> & RuleOptions): AlertRule {
  const same = conditionsEqual(live.condition, edit.condition);
  const { validUntil: _v, repeat: _r, ...rest } = live;
  void _v;
  void _r;
  return { ...rest, kind: edit.kind, condition: { ...edit.condition }, ...options(edit), firedAt: same ? live.firedAt : undefined, lastObserved: undefined };
}

/** A price `pct`% away from `price`, in whole paise. */
export function priceFromNow(price: number, pct: number): number {
  return Math.round(price * (1 + pct / 100));
}

/** Move a price level to another stock, keeping its % distance from the current price. */
export function rebasePrice(c: PriceCondition, fromPrice: number, toPrice: number): PriceCondition {
  return { ...c, threshold: Math.round((c.threshold / fromPrice) * toPrice) };
}

/** The same alert on another instrument: new id, not fired, no baseline, not bookmarked. */
export function copyRule(rule: AlertRule, toInstrumentId: string, now: string, id: string = crypto.randomUUID()): AlertRule {
  return createRule({ instrumentId: toInstrumentId, kind: rule.kind, condition: rule.condition, validUntil: rule.validUntil, repeat: rule.repeat }, now, id);
}
