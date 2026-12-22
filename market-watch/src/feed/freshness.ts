import type { Quote } from "@/domain/types";

export const STALE_AFTER_MS = 10_000;

export type FeedBadge = "Live" | "Delayed" | "Demo" | "Stale";

export function isStale(q: Quote, now: Date): boolean {
  return now.getTime() - Date.parse(q.receivedAt) > STALE_AFTER_MS;
}

const MODE_LABEL: Record<Quote["feedMode"], FeedBadge> = { live: "Live", delayed: "Delayed", demo: "Demo" };

export function feedBadge(q: Quote | undefined, now: Date): FeedBadge | "Unavailable" {
  if (!q) return "Unavailable";
  return isStale(q, now) ? "Stale" : MODE_LABEL[q.feedMode];
}
