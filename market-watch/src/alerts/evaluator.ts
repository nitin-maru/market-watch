import type { AlertEvent, AlertRule, Quote } from "@/domain/types";
import { isStale } from "@/feed/freshness";

/**
 * Compare one observed quote with one rule. Fires only on a crossing between the
 * previous observed price and this one, never from stale data, and only once
 * until the rule is re-armed.
 */
export function evaluateRule(rule: AlertRule, q: Quote, now: Date): { rule: AlertRule; event?: AlertEvent } {
  if (q.instrumentId !== rule.instrumentId || !rule.enabled || rule.firedAt || isStale(q, now)) return { rule };

  const observed = { price: q.price, at: q.exchangeTimestamp };
  const prev = rule.lastObserved?.price;
  if (prev === undefined) return { rule: { ...rule, lastObserved: observed } };

  const crossed =
    rule.direction === "above"
      ? prev < rule.threshold && q.price >= rule.threshold
      : prev > rule.threshold && q.price <= rule.threshold;
  if (!crossed) return { rule: { ...rule, lastObserved: observed } };

  const at = now.toISOString();
  return {
    rule: { ...rule, lastObserved: observed, firedAt: at },
    event: {
      id: crypto.randomUUID(),
      ruleId: rule.id,
      instrumentId: rule.instrumentId,
      kind: rule.kind,
      direction: rule.direction,
      threshold: rule.threshold,
      price: q.price,
      at,
    },
  };
}
