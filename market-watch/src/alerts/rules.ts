import type { AlertRule, Direction, RuleKind } from "@/domain/types";

export function createRule(
  input: { instrumentId: string; kind: RuleKind; direction: Direction; threshold: number },
  now: string,
  id: string = crypto.randomUUID(),
): AlertRule {
  return { id, ...input, enabled: true, bookmarked: false, createdAt: now };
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

export function isAlreadyPast(rule: Pick<AlertRule, "direction" | "threshold">, price: number): boolean {
  return rule.direction === "above" ? price >= rule.threshold : price <= rule.threshold;
}

export function alertTitle(kind: RuleKind): string {
  return kind === "reminder" ? "Your price reminder hit." : "Your target or stop loss hit.";
}

/**
 * Apply an editor's changes to the live rule (not the editor's stale copy).
 * The fired state survives only if the level itself is unchanged.
 */
export function applyRuleEdit(live: AlertRule, edit: { kind: RuleKind; direction: Direction; threshold: number }): AlertRule {
  const sameLevel = live.direction === edit.direction && live.threshold === edit.threshold;
  return { ...live, ...edit, firedAt: sameLevel ? live.firedAt : undefined, lastObserved: undefined };
}
