import { formatINR } from "@/domain/money";
import { rangePosition } from "@/research/sparkline";

/** Where the price sits between a low and a high (today's range or the 52-week range). */
export function RangeBar({ label, low, high, value }: { label: string; low?: number; high?: number; value: number }) {
  const pos = rangePosition(value, low, high);
  if (pos === null || low === undefined || high === undefined) {
    return <span className="text-xs text-muted">{label} —</span>;
  }
  const pct = Math.round(pos * 100);
  return (
    <span className="flex min-w-0 flex-1 basis-32 items-center gap-1.5 text-[11px] text-muted">
      <span className="shrink-0">{label}</span>
      <span aria-hidden className="relative h-1 min-w-10 flex-1 rounded-full bg-line">
        <span className="absolute top-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground" style={{ left: `${pct}%` }} />
      </span>
      <span aria-hidden className="hidden shrink-0 font-mono tabular-nums sm:inline">{formatINR(low).replace("₹", "")}–{formatINR(high).replace("₹", "")}</span>
      <span className="sr-only">{label} range {formatINR(low)} to {formatINR(high)}, price at {pct}% of it</span>
    </span>
  );
}
