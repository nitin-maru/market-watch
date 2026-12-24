import { getInstrument, sectorOf, type Sector } from "@/data/catalog";
import type { AlertRule, Watchlist } from "@/domain/types";
import { SECTORS } from "@/research/universe";
import { allTags, filterByTag } from "@/watchlist/tags";

/** A group of alerts: a view over lists, tags and sectors (nothing extra is stored). */
export type AlertFilter = { kind: "all" } | { kind: "list"; listId: string } | { kind: "tag"; tag: string } | { kind: "sector"; sector: Sector };

const symbol = (id: string) => getInstrument(id)?.symbol ?? id;
const byName = (a: AlertRule, b: AlertRule) => symbol(a.instrumentId).localeCompare(symbol(b.instrumentId)) || a.createdAt.localeCompare(b.createdAt);

function instrumentsFor(lists: Watchlist[], f: AlertFilter): ((id: string) => boolean) {
  switch (f.kind) {
    case "all":
      return () => true;
    case "list": {
      const ids = new Set(lists.find((l) => l.id === f.listId)?.items.map((i) => i.instrumentId) ?? []);
      return (id) => ids.has(id);
    }
    case "tag": {
      const ids = new Set(lists.flatMap((l) => filterByTag(l.items, f.tag).map((i) => i.instrumentId)));
      return (id) => ids.has(id);
    }
    case "sector":
      return (id) => sectorOf(id) === f.sector;
  }
}

/** The alerts in a group, ordered by symbol and then age. */
export function selectRules(rules: AlertRule[], lists: Watchlist[], f: AlertFilter): AlertRule[] {
  const inGroup = instrumentsFor(lists, f);
  return rules.filter((r) => inGroup(r.instrumentId)).sort(byName);
}

/** The groups worth offering: All, then each list, tag and sector that has at least one alert. */
export function alertFilters(rules: AlertRule[], lists: Watchlist[]): { filter: AlertFilter; label: string; count: number }[] {
  const count = (filter: AlertFilter) => selectRules(rules, lists, filter).length;
  const out: { filter: AlertFilter; label: string; count: number }[] = [{ filter: { kind: "all" }, label: "All", count: rules.length }];
  const candidates: { filter: AlertFilter; label: string }[] = [
    ...[...lists].sort((a, b) => a.position - b.position).map((l) => ({ filter: { kind: "list", listId: l.id } as AlertFilter, label: l.name })),
    ...allTags(lists.flatMap((l) => l.items)).map((tag) => ({ filter: { kind: "tag", tag } as AlertFilter, label: `#${tag}` })),
    ...SECTORS.map((sector) => ({ filter: { kind: "sector", sector } as AlertFilter, label: sector })),
  ];
  for (const c of candidates) {
    const n = count(c.filter);
    if (n) out.push({ ...c, count: n });
  }
  return out;
}
