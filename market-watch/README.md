# Market Watch

A local-first watchlist and price-alert app for Indian instruments (NSE/BSE equities and major indices). Built with Next.js (App Router), TypeScript, Tailwind CSS and Bun. Product spec: [`../spec.md`](../spec.md).

> **Demo data only.** Prices come from a simulated feed, labelled **Demo** throughout the app. They are not market data. The app is informational. Alerts are monitoring conditions, not orders.

## Run

```sh
bun install
bun run dev      # http://localhost:3000
bun test         # domain unit tests
bun run lint
bun run build
```

## What works

- Search a bounded catalog of about 50 instruments; add, remove, pin and reorder them (pinned items sit above a separator).
- Quote rows show price, change (▲/▼ and sign, not colour alone), IST timestamp and a feed badge: `Demo`, or `Stale` after 10 s without an update.
- Alerts: reminder, target or stop loss, with an explicit above/below direction. An alert fires once, when an update crosses the level, never on stale data or on the first price it sees. Pause/resume, edit, re-arm, bookmark, delete.
- In-app popups ("Your target or stop loss hit." / "Your price reminder hit.") announced through a live region, plus an alert history.
- Everything is saved in IndexedDB in this browser. If storage is blocked, the app runs in memory and says so. "Reset local data" clears it.

Alerts are only evaluated while the tab is open and visible. The demo feed pauses when the tab is hidden.

## Layout

```
src/domain      types, paise money helpers, IST time
src/data        instrument catalog + search
src/watchlist   pin/reorder logic
src/feed        QuoteProvider interface, demo provider, freshness
src/alerts      rule helpers + crossing evaluator
src/storage     Repository: IndexedDB (idb) with memory fallback
src/state       processTick + React context store
src/components  UI
```

All prices are integer **paise** (₹1 = 100).

## Adding a real price source

Implement `QuoteProvider` (`src/feed/provider.ts`) and pass it to `<AppStoreProvider provider={...}>` in `src/app/page.tsx`. A provider that needs secret credentials must go through a small stateless server relay, so secrets never reach the browser (see spec §6.1). Check the provider's display and redistribution terms before showing real data to anyone else.
