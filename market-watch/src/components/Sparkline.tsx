import { sparklinePath } from "@/research/sparkline";

const W = 80;
const H = 24;

/** Today's price line. Colour follows the day's direction; the label says it in words. */
export function Sparkline({ prices, up, label }: { prices: number[]; up: boolean; label: string }) {
  const d = sparklinePath(prices, W, H - 2);
  return (
    <svg role="img" aria-label={label} width={W} height={H} viewBox={`0 -1 ${W} ${H}`} className={`shrink-0 ${up ? "text-up" : "text-down"}`}>
      {d && <path d={d} fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />}
    </svg>
  );
}
