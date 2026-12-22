import type { FeedBadge as Badge } from "@/feed/freshness";

const STYLE: Record<Badge | "Unavailable", string> = {
  Live: "border-up text-up",
  Delayed: "border-warn text-warn",
  Demo: "border-accent text-accent",
  Stale: "border-warn text-warn",
  Unavailable: "border-muted text-muted",
};

export function FeedBadge({ badge }: { badge: Badge | "Unavailable" }) {
  return (
    <span className={`inline-block rounded border px-1.5 text-[11px] font-semibold uppercase tracking-wide ${STYLE[badge]}`}>
      {badge}
    </span>
  );
}
