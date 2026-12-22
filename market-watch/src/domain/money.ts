export type ParseResult = { ok: true; paise: number } | { ok: false; error: string };

// Whole rupees: plain digits, western grouping (1,234,567) or Indian grouping (12,34,567).
const WHOLE = String.raw`\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3}`;
const RUPEES_RE = new RegExp(String.raw`^(${WHOLE})?(?:\.(\d{1,2}))?$`);

/** Parse user-entered rupees ("1,234.50") into integer paise without float maths. */
export function parseRupees(input: string): ParseResult {
  const cleaned = input.trim();
  if (cleaned === "") return { ok: false, error: "Enter a price." };
  const m = RUPEES_RE.exec(cleaned);
  if (!m || (m[1] === undefined && m[2] === undefined)) return { ok: false, error: "Enter a positive price with up to 2 decimals." };
  const whole = Number((m[1] ?? "0").replaceAll(",", ""));
  const frac = Number((m[2] ?? "").padEnd(2, "0"));
  const paise = whole * 100 + frac;
  if (!Number.isSafeInteger(paise)) return { ok: false, error: "That price is too large." };
  if (paise <= 0) return { ok: false, error: "Price must be greater than zero." };
  return { ok: true, paise };
}

const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatINR(paise: number): string {
  return inr.format(paise / 100);
}

export function change(price: number, prevClose: number): { abs: number; pct: number } {
  const abs = price - prevClose;
  const pct = prevClose === 0 ? 0 : Math.round((abs / prevClose) * 10000) / 100;
  return { abs, pct };
}
