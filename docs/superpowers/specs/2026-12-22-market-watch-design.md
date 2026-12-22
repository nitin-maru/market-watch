# Design: Market Watch — first build (Foundation + Rules on a demo feed)

**Date:** 2026-12-22
**Source spec:** `/spec.md` (Indian Market Watchlist and Price Alerts)
**Status:** Approved by user

## Intent

Build the app described in `spec.md`: a local-first, responsive watchlist for Indian listed instruments with pinning and price alerts. This is primarily a learning project, so the first build favours a working end-to-end experience over a live market feed. (Reading of intent: Claude's, not contradicted by user.)

## Scope of this build

Spec phases **1 (Foundation)** and **3 (Rules)**, running on a **simulated demo feed**:

- Bounded catalog of ~50 NSE/BSE equities and major indices (static data shipped with the app).
- Search by symbol/name.
- Watchlist: add/remove, pin/unpin, pinned section on top divided by a horizontal separator, reorder, reset local data.
- Quote cards: symbol, name, exchange, price, absolute and % change, timestamp, source, and a persistent feed badge ("Demo"; "Stale" when updates stop). Colour is never the only indicator.
- Alert rules: create / edit / pause / delete; kinds `reminder | target | stopLoss`, explicit `above | below` direction.
- Evaluator: fires on a valid (non-stale) update that crosses the threshold in the chosen direction; fires once, then the rule is marked fired until re-armed.
- In-app toast with titles "Your target or stop loss hit." / "Your price reminder hit.", announced via an accessible live region; alert history list.
- Persistence in IndexedDB behind a repository interface with a versioned schema; quote cache kept separate from user data.

## Non-goals for this build

- Real market data, server relay, licensing review (spec phase 2).
- TipTap notes, share links, export/import, browser notifications (spec phases 3-optional / 4) — next round.
- Auth, backend, database, brokerage or order placement, investment advice.

## Approaches considered

1. **Simulated demo feed** behind a provider-adapter interface — free, no credentials or licensing; clearly labelled "Demo". **Chosen.**
2. Personal broker API (Kite/Upstox) — real prices, but needs user API keys and a server-side relay to keep secrets out of the browser.
3. Licensed vendor feed — required for public launch; costs money and needs terms review.

The adapter interface means option 2 or 3 can replace the demo feed later without touching UI, storage, or alert logic.

## Decided how (Claude's calls, approved with the design)

- New app lives in its own folder, `market-watch/`; the existing `index.html` demo and its `CLAUDE.md`/`AGENTS.md` are left untouched (update `CLAUDE.md` once the app exists).
- Stack per spec: Next.js App Router, TypeScript, Tailwind CSS, Bun. Bun is not installed yet; install it (fallback: Node 26 + npm).
- Initialise a git repository for the work.

## Left to the builder

- Demo feed mechanics (random-walk tick generator, tick rate, simulated market hours/status).
- IndexedDB wrapper choice (raw API vs a small library such as `idb`).
- Component structure, test tooling, and decimal-safe price handling approach.
- Stale threshold (suggest ~10 s without a tick).
