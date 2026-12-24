// Alerts saved before Phase 3 stored a flat { direction, threshold } price level.
// These turn that shape into a price condition; anything else passes through unchanged.

type Obj = Record<string, unknown>;
const isFlat = (x: unknown): x is Obj => typeof x === "object" && x !== null && !("condition" in x) && "direction" in x && "threshold" in x;

function toCondition(x: Obj): { rest: Obj; condition: Obj } {
  const { direction, threshold, ...rest } = x;
  return { rest, condition: { type: "price", direction, threshold } };
}

export function upgradeRule(x: unknown): unknown {
  if (!isFlat(x)) return x;
  const { rest, condition } = toCondition(x);
  return { ...rest, condition };
}

export function upgradeEvent(x: unknown): unknown {
  if (!isFlat(x)) return x;
  const { rest, condition } = toCondition(x);
  return { ...rest, condition, value: x.price, level: x.threshold };
}
