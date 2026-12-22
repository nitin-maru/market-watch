"use client";

import { getInstrument } from "@/data/catalog";
import { change, formatINR } from "@/domain/money";
import { formatTimeIST } from "@/domain/time";
import type { WatchlistItem } from "@/domain/types";
import { feedBadge } from "@/feed/freshness";
import { useRef, useState } from "react";
import { noteId } from "@/notes/note";
import { useAppStore, useIntraday, useNow, useQuote } from "@/state/app-store";
import { parseTags } from "@/watchlist/tags";
import { FeedBadge } from "./FeedBadge";
import { RangeBar } from "./RangeBar";
import { Sparkline } from "./Sparkline";
import { TextPromptDialog } from "./TextPromptDialog";

const btn = "rounded p-1.5 text-sm hover:bg-accent/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-30";

export function QuoteRow({ item, canMove, isFirst, isLast, selected, onSelect }: { item: WatchlistItem; canMove: boolean; isFirst: boolean; isLast: boolean; selected: boolean; onSelect: () => void }) {
  const { pin, move, remove, rules, setTags, notes } = useAppStore();
  const [editingTags, setEditingTags] = useState(false);
  const tagsBtn = useRef<HTMLButtonElement>(null);
  const hasNote = !!notes[noteId.instrument(item.instrumentId)];
  const q = useQuote(item.instrumentId);
  const now = useNow();
  const inst = getInstrument(item.instrumentId);
  const badge = feedBadge(q, now);
  const stale = badge === "Stale" || badge === "Unavailable";
  const ch = q ? change(q.price, q.prevClose) : undefined;
  const up = (ch?.abs ?? 0) >= 0;
  const ruleCount = rules.filter((r) => r.instrumentId === item.instrumentId).length;
  const label = inst?.symbol ?? item.instrumentId;
  const intraday = useIntraday(item.instrumentId);

  return (
    <li className={`rounded-lg border px-3 py-2 ${selected ? "border-accent bg-accent/5" : "border-line bg-surface"}`}>
      <div className="flex items-start justify-between gap-2">
        <button onClick={onSelect} aria-pressed={selected} className="min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded">
          <span className="font-semibold">{item.pinned && <span aria-hidden>★ </span>}{label}</span>{" "}
          <span className="text-xs text-muted">{inst?.exchange}</span>
          {ruleCount > 0 && <span className="ml-1 text-xs text-muted">· {ruleCount} alert{ruleCount > 1 ? "s" : ""}</span>}
          {hasNote && <span className="ml-1 text-xs text-muted">· note</span>}
          <span className="block truncate text-sm text-muted">{inst?.name ?? "Unknown instrument"}</span>
          {item.tags && item.tags.length > 0 && (
            <span className="mt-1 flex flex-wrap gap-1">
              {item.tags.map((t) => <span key={t} className="rounded-full bg-accent/10 px-2 py-0.5 text-xs text-accent">#{t}</span>)}
            </span>
          )}
        </button>
        {ch && intraday.length > 1 && (
          <Sparkline prices={intraday.map((p) => p.price)} up={up} label={`${label} today: ${up ? "up" : "down"} ${Math.abs(ch.pct).toFixed(2)}%`} />
        )}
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
      {q && (
        <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1">
          <RangeBar label="Day" low={q.dayLow} high={q.dayHigh} value={q.price} />
          <RangeBar label="52 wk" low={q.low52w} high={q.high52w} value={q.price} />
        </div>
      )}
      <div className="mt-1 flex flex-wrap items-center justify-between gap-1">
        <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted">
          <FeedBadge badge={badge} />
          {q && <time dateTime={q.exchangeTimestamp}>{formatTimeIST(q.exchangeTimestamp)} IST</time>}
          {q && <span className="truncate">· {q.source}</span>}
        </span>
        <span className="flex items-center">
          <button ref={tagsBtn} className={btn} aria-label={`Tags for ${label}`} onClick={() => setEditingTags(true)}>Tags</button>
          <button className={btn} aria-pressed={item.pinned} aria-label={`${item.pinned ? "Unpin" : "Pin"} ${label}`} onClick={() => pin(item.instrumentId, !item.pinned)}>
            {item.pinned ? "Unpin" : "Pin"}
          </button>
          <button className={btn} aria-label={`Move ${label} up`} disabled={!canMove || isFirst} onClick={() => move(item.instrumentId, -1)}>↑</button>
          <button className={btn} aria-label={`Move ${label} down`} disabled={!canMove || isLast} onClick={() => move(item.instrumentId, 1)}>↓</button>
          <button className={btn} aria-label={`Remove ${label}`} onClick={() => remove(item.instrumentId)}>✕</button>
        </span>
      </div>
      {editingTags && (
        <TextPromptDialog
          title={`Tags for ${label}`}
          label="Tags, separated by commas"
          hint="For example: IT, long term. Up to 5."
          initial={(item.tags ?? []).join(", ")}
          submitLabel="Save"
          onSubmit={(text) => {
            const r = parseTags(text);
            if (!r.ok) return r;
            setTags(item.instrumentId, r.tags);
            return { ok: true };
          }}
          onClose={() => {
            setEditingTags(false);
            requestAnimationFrame(() => tagsBtn.current?.focus());
          }}
        />
      )}
    </li>
  );
}
