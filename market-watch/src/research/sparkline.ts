/** Where `value` sits between `low` and `high`, clamped to 0..1; null without both bounds, 0.5 for a flat range. */
export function rangePosition(value: number, low?: number, high?: number): number | null {
  if (low === undefined || high === undefined) return null;
  if (high <= low) return 0.5;
  return Math.min(1, Math.max(0, (value - low) / (high - low)));
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/** SVG path for a price line in a width × height box (highest price at the top); "" for fewer than 2 points. */
export function sparklinePath(prices: number[], width: number, height: number): string {
  if (prices.length < 2) return "";
  const lo = Math.min(...prices);
  const hi = Math.max(...prices);
  const step = width / (prices.length - 1);
  const y = (p: number) => (hi === lo ? height / 2 : ((hi - p) / (hi - lo)) * height);
  return prices.map((p, i) => `${i ? "L" : "M"}${r2(i * step)},${r2(y(p))}`).join(" ");
}
