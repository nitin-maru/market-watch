import type { WatchlistItem } from "@/domain/types";

type Sections = { pinned: WatchlistItem[]; others: WatchlistItem[] };

const byPos = (a: WatchlistItem, b: WatchlistItem) => a.position - b.position;
const renumber = (xs: WatchlistItem[]) => xs.map((x, position) => ({ ...x, position }));
const join = (s: Sections): WatchlistItem[] => [...renumber(s.pinned), ...renumber(s.others)];

export function splitSections(list: WatchlistItem[]): Sections {
  return {
    pinned: list.filter((i) => i.pinned).sort(byPos),
    others: list.filter((i) => !i.pinned).sort(byPos),
  };
}

export function addItem(list: WatchlistItem[], instrumentId: string): WatchlistItem[] {
  if (list.some((i) => i.instrumentId === instrumentId)) return list;
  const s = splitSections(list);
  return join({ pinned: s.pinned, others: [...s.others, { instrumentId, pinned: false, position: 0 }] });
}

export function removeItem(list: WatchlistItem[], instrumentId: string): WatchlistItem[] {
  const s = splitSections(list.filter((i) => i.instrumentId !== instrumentId));
  return join(s);
}

export function setPinned(list: WatchlistItem[], instrumentId: string, pinned: boolean, now: string): WatchlistItem[] {
  const item = list.find((i) => i.instrumentId === instrumentId);
  if (!item || item.pinned === pinned) return list;
  const s = splitSections(list.filter((i) => i.instrumentId !== instrumentId));
  if (pinned) {
    return join({ pinned: [{ instrumentId, pinned: true, pinnedAt: now, position: 0 }, ...s.pinned], others: s.others });
  }
  return join({ pinned: s.pinned, others: [{ instrumentId, pinned: false, position: 0 }, ...s.others] });
}

export function moveItem(list: WatchlistItem[], instrumentId: string, delta: -1 | 1): WatchlistItem[] {
  const item = list.find((i) => i.instrumentId === instrumentId);
  if (!item) return list;
  const s = splitSections(list);
  const section = item.pinned ? s.pinned : s.others;
  const from = section.findIndex((i) => i.instrumentId === instrumentId);
  const to = from + delta;
  if (to < 0 || to >= section.length) return list;
  const next = [...section];
  [next[from], next[to]] = [next[to], next[from]];
  return join(item.pinned ? { pinned: next, others: s.others } : { pinned: s.pinned, others: next });
}
