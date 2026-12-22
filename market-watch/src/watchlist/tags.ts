import type { WatchlistItem } from "@/domain/types";

export const MAX_TAGS = 5;
export const MAX_TAG_LENGTH = 20;

const key = (t: string) => t.toLowerCase();

/** Parse "IT, long term" into tags: trimmed, inner spaces collapsed, duplicates dropped ignoring case. */
export function parseTags(input: string): { ok: true; tags: string[] } | { ok: false; error: string } {
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const raw of input.split(",")) {
    const t = raw.trim().replace(/\s+/g, " ");
    if (!t || seen.has(key(t))) continue;
    if (t.length > MAX_TAG_LENGTH) return { ok: false, error: `Keep each tag to ${MAX_TAG_LENGTH} characters or fewer.` };
    seen.add(key(t));
    tags.push(t);
  }
  if (tags.length > MAX_TAGS) return { ok: false, error: `Use up to ${MAX_TAGS} tags.` };
  return { ok: true, tags };
}

export function setItemTags(items: WatchlistItem[], instrumentId: string, tags: string[]): WatchlistItem[] {
  return items.map((i) => {
    if (i.instrumentId !== instrumentId) return i;
    const next: WatchlistItem = { ...i, tags };
    if (!tags.length) delete next.tags;
    return next;
  });
}

export function allTags(items: WatchlistItem[]): string[] {
  const byKey = new Map<string, string>();
  for (const t of items.flatMap((i) => i.tags ?? [])) if (!byKey.has(key(t))) byKey.set(key(t), t);
  return [...byKey.values()].sort((a, b) => key(a).localeCompare(key(b)));
}

export function filterByTag(items: WatchlistItem[], tag: string | undefined): WatchlistItem[] {
  if (!tag) return items;
  return items.filter((i) => i.tags?.some((t) => key(t) === key(tag)));
}
