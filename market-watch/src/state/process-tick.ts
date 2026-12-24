import type { DayContext } from "@/alerts/conditions";
import { evaluateRule } from "@/alerts/evaluator";
import type { AlertEvent, AlertRule, Quote } from "@/domain/types";

/** Run one quote through every rule. Returns the same array when nothing changed. */
export function processTick(
  rules: AlertRule[],
  q: Quote,
  now: Date,
  ctxFor: (instrumentId: string) => DayContext,
): { rules: AlertRule[]; changed: AlertRule[]; events: AlertEvent[] } {
  const changed: AlertRule[] = [];
  const events: AlertEvent[] = [];
  let ctx: DayContext | undefined;
  const next = rules.map((r) => {
    if (r.instrumentId !== q.instrumentId) return r;
    ctx ??= ctxFor(q.instrumentId);
    const out = evaluateRule(r, q, now, ctx);
    if (out.rule !== r) changed.push(out.rule);
    if (out.event) events.push(out.event);
    return out.rule;
  });
  return { rules: changed.length ? next : rules, changed, events };
}
