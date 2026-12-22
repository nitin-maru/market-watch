# Technical Specification: Indian Market Watchlist and Price Alerts

**Status:** Foundation draft  
**Product type:** Responsive web application for desktop and mobile browsers  
**Primary stack:** Next.js, TypeScript, Bun, Tailwind CSS, TipTap  
**Data persistence:** Browser-local by default; no application database in the initial release

## 1. Product summary

Build a responsive market-monitoring application where users can browse Indian listed instruments, pin favorites, and set price reminders, targets, and stop-loss levels. The app displays the source and freshness of each quote. When a configured price condition is observed, it presents an in-app alert and, when supported and permitted, a browser notification.

The product is informational. It does not place orders or provide personalized investment advice. Targets and stop losses are user-defined monitoring conditions, not exchange orders.

## 2. Assumptions and product decisions

- Initial coverage focuses on NSE and BSE cash-equity symbols and major indices. Derivatives can be a later scope decision.
- Live prices require a market-data source whose terms allow the intended display and redistribution. Open-source application code does not make exchange data free to redistribute. NSE describes real-time feeds as subscription products and publishes data-use policy; BSE also offers market-data products. The implementation must verify current terms and costs before launch. [NSE real-time data](https://www.nse.in/static/market-data/real-time-data-subscription) · [NSE data usage policy](https://www.nseindia.in/static/market-data/nse-data-policy) · [BSE market-data portal](https://marketdata.bseindia.com/)
- Do not scrape exchange or broker websites as the production feed. Use a licensed exchange/vendor/broker feed, or a clearly labeled delayed/demo source where its terms permit.
- The browser keeps personal watchlists and alert rules in IndexedDB. Authentication is optional in the first release because local-only data does not require accounts.
- “Public sharing” means creating a shareable URL containing a compact, read-only snapshot of selected symbols and user-entered levels. Anyone with the link can view it. No server-side persistence, discoverability, revocation, or guaranteed long-term availability is implied. If durable public pages or account sync become requirements, add a backend and persistent store in a later phase.
- Monitoring is reliable only while a browser tab is active and receiving data. Background or closed-app alert delivery requires a backend monitoring service and push infrastructure.
- No Spring AI dependency is required for core market monitoring. It may be added later for optional natural-language help, with strict boundaries against generating or triggering trades.

## 3. Goals and non-goals

### Goals

- Fast, usable watchlist and quote experience on mobile and desktop browsers.
- Clearly distinguish live, delayed, stale, and unavailable data.
- Let users create, edit, pause, and remove price alerts locally.
- Support bookmark organization and sharing of selected user-created watchlist details.
- Keep the core stack open source and keep personal data on the user’s device by default.

### Non-goals for MVP

- Brokerage connectivity, order placement, portfolio accounting, or investment recommendations.
- Guaranteed alerting while the app is closed.
- Public social directory, comments, likes, or server-hosted user profiles.
- Persisting user data on an application server.

## 4. User stories

1. As a visitor, I can search supported symbols and see the latest available quote with timestamp and source.
2. As a user, I can pin/unpin a symbol and see pinned symbols at the top of my watchlist.
3. As a user, I can set one or more reminder, target, or stop-loss conditions for a symbol.
4. As a user, I can see an in-app popup/toast when a condition is crossed, and avoid repeated notifications for the same crossing.
5. As a user, I can bookmark a symbol or a specific alert rule and add a note.
6. As a user, I can share a read-only snapshot using a link and understand that anyone with the link can view it.
7. As a user, I can export/import my local data for backup or moving browsers.

## 5. Functional requirements

### 5.1 Quotes and market status

- Show symbol, company/instrument name, exchange, last traded/available price, absolute and percentage change, quote timestamp, and feed status.
- Show market-open/closed status using exchange calendar data supplied by the data adapter; do not infer solely from the client clock.
- Display a persistent “Live”, “Delayed”, “Demo”, or “Stale” indicator. Show timestamp and source details in the quote view.
- On feed loss, retain the last quote only as stale and stop representing it as current.
- Support search by symbol/name and a bounded initial instrument universe. Do not imply full-market coverage until the provider’s entitlement confirms it.

### 5.2 Watchlist and bookmarks

- Pinning a symbol moves it to the top section, ordered by user choice or most recently pinned.
- Users can bookmark an individual alert rule separately from the symbol.
- Support notes and labels locally. A horizontal separator can visually divide pinned/bookmarked items from the rest of the list.
- Provide rename, reorder, delete, and reset-local-data controls.

### 5.3 Price rules and alerts

- Rule types: reminder at price, target above price, stop loss below price. Let the user select direction explicitly so rules can also cover reverse scenarios.
- Store the trigger value, symbol/exchange, creation time, enabled state, last observed quote time/value, and fired state.
- Trigger when a valid quote crosses the configured threshold in the chosen direction. Avoid firing from stale data; deduplicate a rule until it is reset or re-armed.
- The in-app message should identify the symbol, rule type, threshold, observed quote, and timestamp. Use the requested wording as a clear title: “Your target or stop loss hit.” For reminders, use “Your price reminder hit.”
- Browser notifications require user permission and are best-effort. The in-app alert remains the primary MVP behavior.
- Alert evaluation must state that it uses observed feed updates and may miss gaps or be delayed; it is not an execution mechanism.

### 5.4 Sharing

- Generate a read-only URL encoding a versioned, compact snapshot of explicitly selected symbols, notes, and alert levels.
- Do not include authentication secrets, browser identifiers, or unrelated local data. Warn users that anyone possessing the link can view its contents.
- Validate and sanitize imported/shared payloads, cap URL payload size, and reject unsupported versions. For larger content, use file export/import.
- A self-contained URL cannot be reliably revoked or updated after sharing. Durable, revocable public links require server storage and are out of MVP scope.

### 5.5 Rich text notes (TipTap)

Support the requested formatting in notes: bold and italic; three heading levels plus normal text; inline code and code blocks/snippets; bullet lists and ordered lists; horizontal rules. Persist a versioned TipTap JSON document locally. Sanitize content on render/import and do not execute embedded HTML or scripts.

## 6. Technical architecture

### 6.1 Recommended MVP architecture

- **Frontend:** Next.js App Router with TypeScript, Tailwind CSS, responsive layouts, and client components only where browser storage or live updates are needed. Next.js officially documents App Router and TypeScript support. [Next.js documentation](https://nextjs.org/docs/app/getting-started)
- **Runtime/tooling:** Bun for install, scripts, and development where compatible. Confirm deployment platform support for the chosen Bun/Next.js setup before committing to hosting.
- **Editor:** TipTap with only the required extensions to keep the editor surface small.
- **Local persistence:** IndexedDB behind a repository interface; versioned schema and migration path. Keep ephemeral quote cache separate from user-created data. Provide JSON export/import and clear-data controls.
- **Quote transport:** A provider adapter interface that can consume an authorized WebSocket or streaming feed. Browser credentials must not expose privileged vendor secrets. If the provider requires secret credentials, a thin server-side relay is needed; it can remain stateless and need not store user data.
- **Auth:** Defer authentication until cloud sync, durable public sharing, or server-owned features are added. If required later, evaluate an open-source library compatible with the selected Next.js version and session model; auth alone does not provide storage.

### 6.2 Data flow

1. The quote adapter connects to an authorized market-data source.
2. It normalizes provider events into a stable internal quote model.
3. The UI subscribes to normalized quote updates and marks their freshness.
4. A client-side alert evaluator compares valid updates with local rules.
5. Fired conditions are persisted locally and shown in the alert center/toast.

### 6.3 Spring AI and backend guidance

Spring AI is an integration framework for AI models and tools; it is not needed to stream quotes or evaluate deterministic price thresholds. Its official docs position it around model, vector-store, and tool integration. [Spring AI reference](https://docs.spring.io/spring-ai/reference/index.html)

If the project later needs AI features or a Java backend, use Spring Boot/Spring AI as a separate service for an explicitly scoped feature. Do not put market quote correctness or alert triggering behind an LLM. For market-feed secrets, a small stateless relay can be implemented with the existing deployment stack; choose Spring Boot only if Java ecosystem needs justify its operational cost.

## 7. Data model (local)

```ts
type Instrument = {
  id: string;             // stable exchange:symbol key
  exchange: "NSE" | "BSE";
  symbol: string;
  name: string;
  instrumentType: "equity" | "index";
};

type AlertRule = {
  id: string;
  instrumentId: string;
  kind: "reminder" | "target" | "stopLoss";
  direction: "above" | "below";
  threshold: number;
  enabled: boolean;
  bookmarked: boolean;
  note?: TipTapJSON;
  createdAt: string;
  lastObserved?: { price: number; at: string };
  firedAt?: string;
};

type WatchlistItem = {
  instrumentId: string;
  pinned: boolean;
  position: number;
  note?: TipTapJSON;
};
```

Quotes are transient and should include `price`, `currency`, `source`, `feedMode`, `exchangeTimestamp`, and `receivedAt`. Use decimal-safe numeric handling and validate provider precision.

## 8. Security, privacy, and reliability

- Treat browser storage as accessible to scripts running in the same origin and potentially cleared by the user/browser. Do not store credentials or secrets there.
- Enforce HTTPS in production and apply a restrictive Content Security Policy.
- Validate all provider messages and imported/shared data; escape rich text output and sanitize HTML.
- Clearly disclose that shared URL content is visible to link recipients and may appear in browser history or logs.
- Handle reconnects with bounded backoff, stale-state transitions, and a visible connection indicator.
- Respect provider redistribution, display, caching, attribution, and derived-data terms before public launch.

## 9. Accessibility and responsive behavior

- Mobile-first layouts with touch-friendly controls and no horizontal overflow at common phone widths.
- Keyboard-operable search, watchlist, editor, dialogs, and alert controls; visible focus states.
- Announce triggered alerts through accessible live regions, while avoiding excessive repeated announcements.
- Color is not the only indicator for price movement or feed status; include labels/icons and readable contrast.
- Support reduced-motion preferences.

## 10. MVP acceptance criteria

- App works in current evergreen desktop and mobile browsers at responsive widths.
- A user can search supported instruments, pin them, and create/edit/delete local price rules.
- Quote cards identify feed mode, source, and timestamp; stale updates are visibly stale.
- A threshold crossing from a valid update produces one in-app alert and marks the rule fired.
- Local data survives reload, can be exported/imported, and can be cleared by the user.
- Shared snapshots open read-only and disclose their visibility and non-revocable nature.
- Rich text supports all listed formatting and safely round-trips through local storage.
- No database is required for the MVP; any relay required by the provider is stateless with respect to user data.

## 11. Delivery phases

1. **Foundation:** UI shell, instrument search/catalog, local repository, responsive watchlist.
2. **Quotes:** Integrate a selected authorized source; implement freshness, reconnect, and market status.
3. **Rules:** Add alert editing, crossing evaluator, fired history, browser notification opt-in.
4. **Notes and sharing:** TipTap notes, snapshot link, export/import, privacy copy.
5. **Hardening:** Accessibility, provider entitlement review, performance checks, browser compatibility, operational monitoring.

## 12. Decisions to confirm before implementation

- Select the specific market-data provider and confirm display/redistribution rights, coverage, latency, and pricing.
- Choose whether initial coverage is NSE, BSE, or both, and equity only or indices too.
- Confirm whether alerts may be limited to an open browser tab for the first release.
- Decide whether public sharing can be an encoded snapshot link or whether durable/revocable links justify adding server persistence.
- Confirm whether login is deferred, as recommended for the local-first MVP.

## 13. Source notes

Market-data terms and available products can change. Recheck current exchange/vendor documentation and obtain appropriate permissions before release. Sources consulted for this draft: [NSE real-time data subscription](https://www.nse.in/static/market-data/real-time-data-subscription), [NSE Data Sharing & Usage Policy](https://www.nseindia.in/static/market-data/nse-data-policy), [BSE market-data portal](https://marketdata.bseindia.com/), [Next.js documentation](https://nextjs.org/docs/app/getting-started), and [Spring AI reference](https://docs.spring.io/spring-ai/reference/index.html).
