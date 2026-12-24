import type { AlertEvent, AlertRule, Quote } from "@/domain/types";
import { istDate } from "@/domain/time";
import { isStale } from "@/feed/freshness";
import { directionOf, measure, type DayContext } from "./conditions";

/** Past its "valid until" date (an inclusive IST date). */
export function isExpired(rule: AlertRule, now: Date): boolean {
  return rule.validUntil !== undefined && rule.validUntil < istDate(now);
}

/** When a fired rule with a repeat re-arms itself. */
export function rearmsAt(rule: AlertRule): Date | undefined {
  if (!rule.firedAt || !rule.repeat) return undefined;
  return new Date(Date.parse(rule.firedAt) + rule.repeat.cooldownMinutes * 60_000);
}

/**
 * Compare one observed quote with one rule. The condition is reduced to a value
 * and a level; the rule fires only when value − level crosses zero between two
 * readings, never from stale or missing data, and once until it is re-armed
 * (by hand, or by its repeat cooldown).
 */
export function evaluateRule(rule: AlertRule, q: Quote, now: Date, ctx: DayContext): { rule: AlertRule; event?: AlertEvent } {
  if (q.instrumentId !== rule.instrumentId || !rule.enabled || isExpired(rule, now) || isStale(q, now)) return { rule };

  let r = rule;
  if (r.firedAt) {
    const at = rearmsAt(r);
    if (!at || now < at) return { rule };
    r = { ...r, firedAt: undefined, lastObserved: undefined };
  }

  const m = measure(r.condition, q, ctx);
  if (!m) return { rule: r.lastObserved === undefined ? r : { ...r, lastObserved: undefined } };

  const diff = m.value - m.level;
  const observed = { diff, at: q.exchangeTimestamp };
  const prev = r.lastObserved?.diff;
  if (prev === undefined) return { rule: { ...r, lastObserved: observed } };

  const crossed = directionOf(r.condition) === "above" ? prev < 0 && diff >= 0 : prev > 0 && diff <= 0;
  if (!crossed) return { rule: { ...r, lastObserved: observed } };

  const at = now.toISOString();
  return {
    rule: { ...r, lastObserved: observed, firedAt: at },
    event: {
      id: crypto.randomUUID(),
      ruleId: r.id,
      instrumentId: r.instrumentId,
      kind: r.kind,
      condition: r.condition,
      value: m.value,
      level: m.level,
      price: q.price,
      at,
    },
  };
}
