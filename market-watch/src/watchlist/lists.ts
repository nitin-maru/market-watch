import type { Watchlist, WatchlistItem } from "@/domain/types";

export const MAX_LISTS = 10;
export const MAX_LIST_NAME = 30;
export const DEFAULT_LIST_ID = "default";
export const DEFAULT_LIST_NAME = "My watchlist";

export type ListsResult = { ok: true; lists: Watchlist[] } | { ok: false; error: string };

const renumber = (ls: Watchlist[]) => ls.map((l, position) => (l.position === position ? l : { ...l, position }));
const sorted = (ls: Watchlist[]) => [...ls].sort((a, b) => a.position - b.position);

function nameError(lists: Watchlist[], raw: string, exceptId?: string): { name: string } | { error: string } {
  const name = raw.trim().replace(/\s+/g, " ");
  if (!name) return { error: "Give the list a name." };
  if (name.length > MAX_LIST_NAME) return { error: `Use ${MAX_LIST_NAME} characters or fewer.` };
  if (lists.some((l) => l.id !== exceptId && l.name.toLowerCase() === name.toLowerCase())) {
    return { error: "You already have a list with that name." };
  }
  return { name };
}

export function createList(lists: Watchlist[], name: string, id: string, now: string): ListsResult {
  if (lists.length >= MAX_LISTS) return { ok: false, error: `You can have up to ${MAX_LISTS} lists.` };
  const n = nameError(lists, name);
  if ("error" in n) return { ok: false, error: n.error };
  return { ok: true, lists: renumber([...sorted(lists), { id, name: n.name, position: lists.length, createdAt: now, items: [] }]) };
}

export function renameList(lists: Watchlist[], id: string, name: string): ListsResult {
  if (!lists.some((l) => l.id === id)) return { ok: false, error: "That list no longer exists." };
  const n = nameError(lists, name, id);
  if ("error" in n) return { ok: false, error: n.error };
  return { ok: true, lists: lists.map((l) => (l.id === id ? { ...l, name: n.name } : l)) };
}

export function deleteList(lists: Watchlist[], id: string): ListsResult {
  if (lists.length <= 1) return { ok: false, error: "You need at least one list." };
  return { ok: true, lists: renumber(sorted(lists.filter((l) => l.id !== id))) };
}

/** Apply an item-ordering change (see ordering.ts) to one list. Returns the same array if nothing changed. */
export function updateListItems(lists: Watchlist[], id: string, fn: (items: WatchlistItem[]) => WatchlistItem[]): Watchlist[] {
  let changed = false;
  const next = lists.map((l) => {
    if (l.id !== id) return l;
    const items = fn(l.items);
    if (items === l.items) return l;
    changed = true;
    return { ...l, items };
  });
  return changed ? next : lists;
}

/** Every instrument in any list, once, sorted: what the feed must follow so all alerts keep working. */
export function watchedIds(lists: Watchlist[]): string[] {
  return [...new Set(lists.flatMap((l) => l.items.map((i) => i.instrumentId)))].sort();
}

export function newDefaultList(now: string, items: WatchlistItem[] = []): Watchlist {
  return { id: DEFAULT_LIST_ID, name: DEFAULT_LIST_NAME, position: 0, createdAt: now, items };
}
