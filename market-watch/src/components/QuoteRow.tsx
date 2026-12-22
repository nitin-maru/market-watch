"use client";

import { getInstrument } from "@/data/catalog";
import { change, formatINR } from "@/domain/money";
import { formatTimeIST } from "@/domain/time";
import type { WatchlistItem } from "@/domain/types";
import { feedBadge } from "@/feed/freshness";
import { useAppStore, useNow, useQuote } from "@/state/app-store";
import { FeedBadge } from "./FeedBadge";

const btn = "rounded p-1.5 text-sm hover:bg-accent/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-30";

export function QuoteRow({ item, isFirst, isLast, selected, onSelect }: { item: WatchlistItem; isFirst: boolean; isLast: boolean; selected: boolean; onSelect: () => void }) {
  const { pin, move, remove, rules } = useAppStore();
  const q = useQuote(item.instrumentId);
  const now = useNow();
  const inst = getInstrument(item.instrumentId);
  const badge = feedBadge(q, now);
  const stale = badge === "Stale" || badge === "Unavailable";
  const ch = q ? change(q.price, q.prevClose) : undefined;
  const up = (ch?.abs ?? 0) >= 0;
  const ruleCount = rules.filter((r) => r.instrumentId === item.instrumentId).length;
  const label = inst?.symbol ?? item.instrumentId;

  return (
    <li className={`rounded-lg border px-3 py-2 ${selected ? "border-accent bg-accent/5" : "border-line bg-surface"}`}>
      <div className="flex items-start justify-between gap-2">
        <button onClick={onSelect} aria-pressed={selected} className="min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded">
          <span className="font-semibold">{item.pinned && <span aria-hidden>★ </span>}{label}</span>{" "}
          <span className="text-xs text-muted">{inst?.exchange}</span>
          {ruleCount > 0 && <span className="ml-1 text-xs text-muted">· {ruleCount} alert{ruleCount > 1 ? "s" : ""}</span>}
          <span className="block truncate text-sm text-muted">{inst?.name ?? "Unknown instrument"}</span>
        </button>
        <div className={`shrink-0 text-right ${stale ? "opacity-60" : ""}`}>
          <div className="font-mono text-base font-semibold tabular-nums">{q ? formatINR(q.price) : "—"}</div>
          {ch && (
            <div className={`font-mono text-xs tabular-nums ${up ? "text-up" : "text-down"}`}>
              <span aria-hidden>{up ? "▲" : "▼"} </span>
              <span className="sr-only">{up ? "Up" : "Down"} </span>
              {up ? "+" : "−"}{formatINR(Math.abs(ch.abs)).replace("₹", "")} ({up ? "+" : "−"}{Math.abs(ch.pct).toFixed(2)}%)
            </div>
          )}
        </div>
      </div>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-1">
        <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted">
          <FeedBadge badge={badge} />
          {q && <time dateTime={q.exchangeTimestamp}>{formatTimeIST(q.exchangeTimestamp)} IST</time>}
          {q && <span className="truncate">· {q.source}</span>}
        </span>
        <span className="flex items-center">
          <button className={btn} aria-pressed={item.pinned} aria-label={`${item.pinned ? "Unpin" : "Pin"} ${label}`} onClick={() => pin(item.instrumentId, !item.pinned)}>
            {item.pinned ? "Unpin" : "Pin"}
          </button>
          <button className={btn} aria-label={`Move ${label} up`} disabled={isFirst} onClick={() => move(item.instrumentId, -1)}>↑</button>
          <button className={btn} aria-label={`Move ${label} down`} disabled={isLast} onClick={() => move(item.instrumentId, 1)}>↓</button>
          <button className={btn} aria-label={`Remove ${label}`} onClick={() => remove(item.instrumentId)}>✕</button>
        </span>
      </div>
    </li>
  );
}
