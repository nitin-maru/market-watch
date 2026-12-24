# 📈 Market Watch

**A local-first watchlist and price-alert app for Indian stocks and indices (NSE / BSE).**
Built with **Next.js 16**, **React 19**, **TypeScript**, **Tailwind CSS 4** and **Bun**.

> ⚠️ **Demo data only.** Every price in this app comes from a **simulated feed**. It is labelled **Demo** everywhere it appears. It is *not* real market data. It is not investment advice, and alerts never place orders. This project exists for learning.

---

## 📚 Table of contents

1. [What is this project?](#-what-is-this-project)
2. [What you will learn](#-what-you-will-learn)
3. [Features](#-features)
4. [Tech stack (and why)](#-tech-stack-and-why)
5. [Prerequisites](#-prerequisites)
6. [Step-by-step setup (macOS, Linux, Windows)](#-step-by-step-setup)
7. [Available commands](#-available-commands)
8. [A guided tour: using the app](#-a-guided-tour-using-the-app)
9. [Project structure](#-project-structure)
10. [How it works (architecture)](#-how-it-works-architecture)
11. [Key concepts explained](#-key-concepts-explained)
12. [Testing](#-testing)
13. [Plugging in a real price source](#-plugging-in-a-real-price-source)
14. [Troubleshooting](#-troubleshooting)
15. [FAQ](#-faq)
16. [Known limitations and roadmap](#-known-limitations-and-roadmap)
17. [Suggested exercises for learners](#-suggested-exercises-for-learners)
18. [Contributing](#-contributing)
19. [Further reading](#-further-reading)

---

## 🧭 What is this project?

Market Watch lets you:

- **Search** for Indian stocks and indices, such as RELIANCE, TCS, INFY, NIFTY 50 and SENSEX.
- **Build a watchlist** and organise it: pin favourites to the top and reorder items.
- **Watch prices move** on a live-updating (simulated) feed.
- **Set alerts**, for example "tell me when TCS goes above ₹4,200" or "when INFY falls 2% from yesterday's close", and get a popup when it happens.
- **Research**: candlestick charts, top gainers and losers, a sector heatmap and a simple stock screener, all on demo data.

It is **local-first**: there is **no server, no database and no login**. Everything you create is stored **inside your own browser** using [IndexedDB](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API). Close the tab, come back later, and your watchlist and alerts are still there.

The product idea is described in [`../spec.md`](../spec.md). The design decisions and the step-by-step build plan live in [`../docs/superpowers/`](../docs/superpowers/).

### What the screen looks like

```
┌──────────────────────────────────────────────────────────────────────┐
│ Market Watch            Demo market (always open) · Simulated feed   │
├──────────────────────────────────────────────────────────────────────┤
│ [ Search symbol or name…                                    ]        │
│                                                                      │
│ PINNED                                                               │
│  NSE:TCS      ₹4,123.50   ▲ +12.40 (+0.30%)   14:32:05 IST  [Demo]   │
│ ──────────────────────────────────────────────────────────────────── │
│ WATCHLIST                                                            │
│  NSE:INFY     ₹1,580.10   ▼ −3.20 (−0.20%)    14:32:05 IST  [Demo]   │
│  NIFTY50      ₹24,310.00  ▲ +40.00 (+0.16%)   14:32:05 IST  [Stale]  │
├──────────────────────────────────────────────────────────────────────┤
│ Alerts for NSE:TCS                                     [+ Add alert] │
│  Target · above ₹4,200.00 · Watching   [Pause] [Edit] [Delete]       │
│                                                                      │
│ Alert history                                                        │
│  14:30:11 IST  Your target or stop loss hit.  NSE:TCS @ ₹4,200.15    │
└──────────────────────────────────────────────────────────────────────┘
```

---

## 🎓 What you will learn

If you read this codebase from top to bottom, you will see real-world examples of:

| Topic | Where to look |
|---|---|
| Next.js App Router with client components | `src/app/`, `src/state/app-store.tsx` |
| Keeping React re-renders small with `useSyncExternalStore` | `src/state/app-store.tsx`, `src/state/quote-store.ts` |
| Versioned IndexedDB migrations, tested against an old database | `src/storage/idb-repository.ts`, `src/storage/migration.test.ts` |
| Keeping business logic **free of React**, so it is easy to test | `src/domain`, `src/alerts`, `src/watchlist` |
| Test-driven development with `bun test` | every `*.test.ts` file |
| Storing data in the browser with IndexedDB (via the `idb` library) | `src/storage/` |
| Designing around an **interface** (adapter pattern) so the data source can be swapped | `src/feed/provider.ts` |
| Handling money safely with integers, with no floating-point bugs | `src/domain/money.ts` |
| Time zones (always showing IST) | `src/domain/time.ts` |
| Accessible UI: ARIA combobox, live regions, native `<dialog>` | `src/components/` |
| Tailwind CSS v4 with design tokens and dark mode | `src/app/globals.css` |
| Technical indicators (moving averages, RSI, VWAP) as small tested functions | `src/research/indicators.ts` |
| Drawing an SVG sparkline with no chart library | `src/research/sparkline.ts`, `src/components/Sparkline.tsx` |
| Wrapping a browser-only chart library in a client component | `src/components/PriceChart.tsx` |
| Modelling many alert types as one tagged union that reduces to "value vs level" | `src/alerts/conditions.ts`, `src/alerts/evaluator.ts` |
| Changing a stored data format safely (database migration plus tolerant import) | `src/alerts/legacy.ts`, `src/storage/idb-repository.ts` |

---

## ✨ Features

### Watchlist
- 🔎 **Search** about 50 NSE/BSE instruments by symbol or company name. Results are ranked by exact symbol match, then by symbol prefix, then by name. NSE is listed before BSE.
- ⌨️ **Keyboard friendly.** Use ↑ / ↓ to move through results and Enter to add.
- 📌 **Pin** important items. Pinned items sit in their own section above a divider.
- ↕️ **Reorder** items with ↑ / ↓ buttons. Items move only within their own section.
- ✕ **Remove** items you no longer need.
- 🗂 **Several watchlists** (up to 10), shown as tabs like in Kite. Create, rename, switch and delete them. Alerts keep working for instruments in *any* list, not just the one on screen.
- 🏷 **Tags.** Give each item up to 5 tags (for example `IT, long term`), then filter the list with the tag chips. Reordering is paused while a filter is on, so items never jump past hidden rows.

### Notes
- 📝 **Rich-text notes** for each instrument, and for each alert (the **Note** button on an alert), written with [TipTap](https://tiptap.dev).
- Only simple formatting is allowed: bold, italic, inline code, headings 1–3, bullet and numbered lists, code blocks and dividers. Notes save automatically as you type.
- Notes are stored as validated JSON, never as HTML, so a note can't inject code into the page.

### Backup and sharing
- 💾 **Export backup** downloads everything (lists, alerts, notes, history and settings such as saved screens) as a `.json` file. **Import backup** checks the file carefully, shows you what it contains, and asks before it **replaces** your current data.
- 🔗 **Share** a list as a link. You choose whether to include your alert levels and your notes. The whole list lives inside the link (after `#s=`), so nothing is uploaded anywhere. Whoever opens the link sees a read-only copy and can click **Add to my lists**.
- ⚠️ Anyone with a share link can see what you put in it, and a link can't be withdrawn once sent. Alert notes are never included.

### Live (simulated) prices
- Prices update every **1.5 seconds** and move by at most ±0.3% per tick.
- Each row shows the **price**, the **change since previous close** (▲/▼ and a +/− sign, so it doesn't rely on colour alone) and the **time in IST**.
- Each row names its **data source** (here, "Simulated demo feed").
- Behind the scenes each quote also carries the **day's open, high, low and volume** and the **52-week range**, and the demo feed keeps about a year of repeatable **daily price history**. They power the range bars, the chart and the screener (see **Research**).
- A **feed badge** shows `Demo`. It turns to `Stale` if a price hasn't updated for **10 seconds**.
- The feed **pauses when the tab is hidden**, which saves CPU, and resumes when you come back.
- Normally the feed follows only the instruments in your lists. While the **Research** panel is open it follows every instrument in the app, so movers, heatmap and screener have prices.

### Research
- 〰️ **Sparkline** on every row: a small line of today's prices (from this visit; it isn't saved), coloured and labelled up or down.
- 📏 **Range bars** under each row: where the price sits in **today's range** and its **52-week range**.
- 📈 **Chart** for the selected instrument, drawn with TradingView's free Lightweight Charts library: **1D** (today's price line) and **1W / 1M / 1Y** candlesticks, with today's candle updating live. Tick **20-day average** (50-day on 1Y) to add a moving-average line.
- 🔬 **Research (demo data)** panel at the bottom of the page, closed until you open it:
  - **Movers:** top 5 gainers, top 5 losers and the 5 most traded stocks.
  - **Heatmap:** every stock as a tile grouped by sector, coloured and signed (▲/▼) by today's change. Tile size is average daily traded value from the demo history (a stand-in for company size, not market capitalisation).
  - **Screener:** filter by sector, price range, % change, being within 5% of the 52-week high or low, and being above or below the 50-day average. **Save screen** keeps up to 10 named screens (saving under an existing name updates it).
- Stocks listed on both NSE and BSE are counted once (the NSE listing). Indices are left out of research views.

### Price alerts
- Three alert types: **Reminder**, **Target** and **Stop loss**.
- Seven **conditions** to watch:
  - **Price**: at or above / at or below a price.
  - **% change** from the previous close, e.g. rises 2% or falls 3%.
  - **Yesterday's high/low**: breaks above yesterday's high or below its low.
  - **52-week high/low**: breaks above or below it.
  - **Moving average**: crosses above or below its 20-, 50- or 200-day average.
  - **RSI(14)**: rises to or falls to a level, e.g. 70 or 30.
  - **Volume spike**: today's volume reaches N× its 20-day average.
- An alert **fires once**, at the moment its condition is **crossed**, and then stays "Fired" until you **Re-arm** it. Set **Repeat after firing** (5 min, 15 min, 1 hour or next day) to have it re-arm itself after a cooldown; it still needs a fresh crossing to fire again.
- **Valid until** (optional): after that date the alert shows **Expired** and never fires.
- Alerts never fire on **stale** data, and never on the **very first** price seen. This prevents false alarms when the page loads.
- If you set a level the price is already past, the editor warns you that it would not fire until the price comes back and crosses it.
- **Pause / Resume**, **Edit**, **Bookmark**, **Copy to…** and **Delete** any alert. Deleting asks for confirmation, and keyboard focus returns to where you were after any dialog closes.
- **Copy to…** puts the same alert on another stock. A price level is moved to the same % distance from the other stock's price, and opens in the editor so you can check it.
- Quick chips: **+5% / −5% / +10% / −10% from now** for a price, **±2% / ±5%** for % change.
- **Click the chart** to set an alert at the price you clicked, or use **+ Alert at ₹…** next to the range tabs.
- **All alerts** (a collapsible panel above Research) lists every alert. Filter it by **watchlist**, **#tag** or **sector**, then **Pause all**, **Resume all** or **Delete all…** for just that group.
- Prices can be typed as `1234.5`, `.5`, `1,234.50` or Indian-style `1,23,456`. Typos like `1 2 3` are rejected instead of guessed.

### Notifications and history
- An in-app popup appears with the message **"Your target or stop loss hit."** or **"Your price reminder hit."**, followed by what happened in words, for example "INFY rose 2.1% from previous close · observed ₹1,532.40". The same wording is used in the history and in browser notifications. The popup is announced to screen readers and closes itself after 8 seconds.
- An **Alert history** panel keeps the most recent 200 fired alerts.
- 🔔 Optional **browser notifications**: tick **Browser notifications** at the bottom of the page and allow them when the browser asks. A system notification then appears when an alert fires while you're looking at another tab or app. The in-app popup still appears as well.

### Storage
- Everything is saved in your browser (IndexedDB). It survives reloads and restarts.
- If the browser blocks storage (for example some private-browsing modes), the app still works **in memory** and shows a clear "Not saved on this device" warning.
- **Reset local data** wipes everything after a confirmation.
- If the app is updated in another tab, this tab shows a **Reload** banner instead of failing silently.

---

## 🧰 Tech stack (and why)

| Tool | Version | Why it is used |
|---|---|---|
| [Next.js](https://nextjs.org/) | 16.5 | React framework. It gives routing, fast dev reloads and an optimised production build. |
| [React](https://react.dev/) | 19.3 | UI library. |
| [TypeScript](https://www.typescriptlang.org/) | 5.x | Types catch mistakes before the code runs. |
| [Tailwind CSS](https://tailwindcss.com/) | 4.3 | Utility classes for styling, with design tokens in one CSS file. |
| [Bun](https://bun.sh/) | 1.5 | A fast package manager **and** the test runner (`bun test`). |
| [idb](https://github.com/jakearchibald/idb) | 8.x | A tiny promise-based wrapper that makes IndexedDB pleasant to use. |
| [TipTap](https://tiptap.dev/) | 3.x | Rich-text editor for notes. Notes are saved as JSON, not HTML. |
| [Lightweight Charts](https://tradingview.github.io/lightweight-charts/) | 5.4 | Candlestick and line charts. Free and open source (Apache-2.0) from TradingView; its logo on the chart is the attribution it asks for. |
| [zod](https://zod.dev/) | 4.x | Checks backup files and share links field by field before the app trusts them. |
| [fake-indexeddb](https://github.com/dumbmatter/fakeIndexedDB) | 6.x | An in-memory IndexedDB, so storage can be tested without a browser. |
| ESLint | 10 | Code-quality checks. |

---

## ✅ Prerequisites

You need **two tools** installed: **Node.js** and **Bun**. You also need **Git** to download the code.

| Tool | Minimum version | Check it with |
|---|---|---|
| Git | any recent | `git --version` |
| Node.js | **20.9 or newer** (Next.js 16 requires it) | `node --version` |
| Bun | **1.5 or newer** | `bun --version` |

> 💡 **Why both Node and Bun?** Bun installs the packages and runs the tests. The Next.js dev server and build run on Node. Having both installed avoids surprises.

A modern browser is also needed: Chrome, Edge, Firefox or Safari, any recent version.

---

## 🚀 Step-by-step setup

### Step 1 — Install Git, Node.js and Bun

<details>
<summary><b>🍎 macOS</b></summary>

The easiest route is [Homebrew](https://brew.sh/). If you don't have it yet, follow the install line on that page.

```sh
brew install git node
brew install oven-sh/bun/bun
```

Without Homebrew:
- Node.js: download the **LTS** installer from https://nodejs.org/
- Bun: `curl -fsSL https://bun.sh/install | bash`, then open a **new** terminal window.
</details>

<details>
<summary><b>🐧 Linux (Ubuntu / Debian and others)</b></summary>

```sh
# Git
sudo apt update && sudo apt install -y git curl unzip

# Node.js: nvm (Node Version Manager) is the easiest way to get a current version
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/master/install.sh | bash
# Close and reopen your terminal, then:
nvm install --lts

# Bun
curl -fsSL https://bun.sh/install | bash
# Close and reopen your terminal (or run: source ~/.bashrc)
```
</details>

<details>
<summary><b>🪟 Windows 10 / 11</b></summary>

1. **Git:** install from https://git-scm.com/download/win and accept the defaults.
2. **Node.js:** install the **LTS** version from https://nodejs.org/
3. **Bun:** open **PowerShell** and run:
   ```powershell
   powershell -c "irm bun.sh/install.ps1 | iex"
   ```
4. Close and reopen PowerShell (or Windows Terminal) so the new commands are found.

> Prefer a Linux-like setup? [WSL](https://learn.microsoft.com/windows/wsl/install) works great. Follow the Linux steps inside it.
</details>

Check that everything is installed:

```sh
git --version
node --version   # should print v20.9.0 or higher
bun --version    # should print 1.5.0 or higher
```

### Step 2 — Download the code

```sh
git clone https://github.com/nitin-maru/market-watch.git
cd market-watch/market-watch
```

> ⚠️ Yes, that's `market-watch/market-watch`. The first folder is the repository, which also holds `docs/`. The second is the app itself.
> All the commands below must be run **inside that inner `market-watch` folder**, the one that contains `package.json`.

### Step 3 — Install dependencies

```sh
bun install
```

This reads `package.json` and downloads everything into a `node_modules/` folder. It takes a few seconds the first time.

### Step 4 — Start the app

```sh
bun run dev
```

You should see something like:

```
▲ Next.js 16.5.3
- Local:   http://localhost:3000
✓ Ready
```

### Step 5 — Open it in your browser

Go to **http://localhost:3000**. 🎉

The dev server reloads the page automatically when you change code. Press **Ctrl + C** in the terminal to stop it.

### Step 6 (optional) — Check everything is healthy

```sh
bun test         # runs the unit tests: expect "82 pass, 0 fail"
bun run lint     # checks code style: expect no output
bun run build    # makes a production build: expect it to finish without errors
```

---

## 🛠 Available commands

Run all of these from inside `market-watch/`.

| Command | What it does |
|---|---|
| `bun install` | Installs all dependencies. Run it once after cloning, and again whenever `package.json` changes. |
| `bun run dev` | Starts the development server at http://localhost:3000, with live reload. |
| `bun run dev --port 3123` | Same, on a different port (useful if 3000 is busy). |
| `bun test` | Runs every `*.test.ts` file once. |
| `bun test --watch` | Re-runs the tests every time you save a file. |
| `bun test src/alerts` | Runs only the tests in one folder. |
| `bun run lint` | Runs ESLint over the project. |
| `bunx tsc --noEmit` | Type-checks the whole project without producing files. |
| `bun run build` | Creates an optimised production build in `.next/`. |
| `bun run start` | Serves the production build (run `build` first) at http://localhost:3000. |

---

## 🗺 A guided tour: using the app

Try this five-minute walkthrough to see every feature.

1. **Add instruments.** Click the search box and type `tcs`. Use the arrow keys to highlight **NSE:TCS** and press **Enter**. Add `infy` and `nifty` the same way.
2. **Pin one.** Click **Pin** on the TCS row. It jumps into the **Pinned** section above the divider.
3. **Reorder.** Use the **↑ / ↓** buttons on the unpinned rows to change their order.
4. **Select a row.** Click the TCS name. The **Alerts** panel below now shows alerts for TCS.
5. **Create an alert.** Click **+ Add alert**:
   - Type: **Target**
   - Alert when price goes: **above**
   - Price (₹): a value just slightly above the current price, for example the current price + 2.
   - Click **Save**. The alert status shows **Watching**.
6. **Wait for it to fire.** The demo price moves randomly, so within a minute or so it will probably cross your level. You will see a popup: **"Your target or stop loss hit."** The alert now shows **Fired**, and an entry appears in **Alert history**.
   *Tip: if it is taking too long, edit the alert and move the level closer to the current price.*
7. **Re-arm.** Click **Re-arm** to let the alert fire again on the next crossing.
8. **Reload the page.** Your watchlist, alerts and history are all still there.
9. **Watch "Stale".** Switch to a different browser tab for more than 10 seconds, then come back. The badges briefly show **Stale** until fresh prices arrive.
10. **Make a second list.** Click **+ New list**, call it `Banks`, and add `hdfc bank` and `sbin`. Switch between the tabs. Each list keeps its own order and pins.
11. **Tag and filter.** Back in your first list, click **Tags** on TCS and type `IT, long term`. Click the **#IT** chip to show only tagged rows, then **All**.
12. **Write a note.** With TCS selected, type in **Notes on TCS**. Try **B**, **H2** and the bullet list. Notes save by themselves ("Saved").
13. **Share.** Click **Share** under the list tabs, tick **My alert levels**, then **Copy link**. Open the link in a new tab: you'll see a read-only preview with **Add to my lists**.
14. **Read a row.** Each row now has a small price line (sparkline) and two range bars: **Day** and **52 wk**.
15. **Use the chart.** Select TCS. Under **Chart: TCS** switch between **1D**, **1W**, **1M** and **1Y**, and tick **20-day average**.
16. **Open Research.** Click **Research (demo data)** near the bottom. **Movers** shows today's top gainers, losers and most traded; **Heatmap** shows every sector. Click **+ Add** next to a stock to add it to your list.
17. **Screen and save.** In **Screener**, click **IT** and type `1,500` in **Min price**. Click **Save screen**, name it `IT over 1500`, then reload the page: the saved chip is still there.
18. **Try a smarter alert.** On TCS, click **+ Add alert**, choose Condition **% change**, click the **−2%** chip, and set **Valid until** to next Friday. Then click the chart above a recent high: a price alert opens, pre-filled at that level.
19. **Copy an alert.** Click **Copy to…** on any alert and pick `INFY`.
20. **Work with groups.** Open **All alerts** near the bottom, click **#IT** (from step 11), then **Pause all**. Only the IT alerts are paused. Click **Resume all**.
21. **Back up.** Click **Export backup** to download a `.json` file. **Import backup** puts it back (after a confirmation).
22. **Clean up.** Click **Reset local data** → **Delete** to remove everything.

---

## 📁 Project structure

```
market-watch/
├── package.json            # dependencies and scripts
├── bun.lock                # exact dependency versions (commit this)
├── next.config.ts          # Next.js configuration
├── tsconfig.json           # TypeScript configuration ("@/..." = "src/...")
├── eslint.config.mjs       # lint rules
├── AGENTS.md               # notes for AI coding agents (Next 16 specifics)
├── public/                 # static files served as-is
└── src/
    ├── app/                # Next.js App Router
    │   ├── layout.tsx      #   page shell: <html>, <body>, title
    │   ├── page.tsx        #   the single page: <AppStoreProvider><Dashboard/>
    │   └── globals.css     #   Tailwind import, colour tokens, dark mode
    │
    ├── domain/             # pure building blocks (no React)
    │   ├── types.ts        #   Instrument, Quote, AlertRule, WatchlistItem, AlertEvent
    │   ├── money.ts        #   parseRupees ("1,234.50" → 123450 paise), formatINR
    │   └── time.ts         #   formatTimeIST
    │
    ├── data/
    │   └── catalog.ts      # the ~50 instruments, demo base prices, sectors, search ranking
    │
    ├── watchlist/
    │   ├── ordering.ts     # add / remove / pin / move logic
    │   ├── lists.ts        # create / rename / delete named watchlists
    │   └── tags.ts         # parse tags, filter by tag
    │
    ├── notes/
    │   └── note.ts         # note format: allow-listed TipTap JSON, checked with zod
    │
    ├── backup/
    │   ├── schema.ts       # zod schemas that check every imported field
    │   └── backup.ts       # build / read backup files
    │
    ├── share/
    │   └── snapshot.ts     # encode / decode the #s= share link
    │
    ├── research/           # market-wide views (no React)
    │   ├── indicators.ts   #   sma, ema, rsi, vwap
    │   ├── universe.ts     #   which stocks research covers; sector order
    │   ├── movers.ts       #   % change, gainers / losers / most active
    │   ├── heatmap.ts      #   group by sector, tile weights, colour levels
    │   ├── screener.ts     #   screen filters and saved screens
    │   ├── screen-form.ts  #   screener form text → filters (with field errors)
    │   ├── sparkline.ts    #   sparkline path and range-bar position
    │   ├── chart-data.ts   #   candles, averages and intraday points for the chart
    │   └── fixtures.test-util.ts # shared test data (not a test itself)
    │
    ├── feed/               # where prices come from
    │   ├── provider.ts     #   QuoteProvider interface (the "plug")
    │   ├── demo-provider.ts#   simulated random-walk feed (day range, volume, history)
    │   ├── demo-history.ts #   seeded, repeatable daily candles for the demo
    │   └── freshness.ts    #   isStale(), feed badge text
    │
    ├── alerts/
    │   ├── conditions.ts   #   alert conditions; day context; measure → value vs level
    │   ├── evaluator.ts    #   decides whether an update fires an alert (crossing, expiry, re-arm)
    │   ├── rules.ts        #   create / edit / re-arm / copy rules, % quick levels, popup titles
    │   ├── rule-form.ts    #   alert editor text → condition (with field errors)
    │   ├── messages.ts     #   what happened, in words; a rule's status line
    │   ├── groups.ts       #   All alerts filters: by list, tag or sector
    │   ├── legacy.ts       #   reads alerts saved before conditions existed
    │   └── notify.ts       #   browser-notification text and when to show one
    │
    ├── storage/            # saving to the browser
    │   ├── types.ts        #   Repository interface
    │   ├── idb-repository.ts     # IndexedDB implementation
    │   ├── memory-repository.ts  # in-memory fallback
    │   ├── repository.ts   #   openRepository(): picks one of the two
    │   └── load.ts         #   loadUserState(): safe startup loading
    │
    ├── state/
    │   ├── session.ts      #   the app's core, no React: load, feed, alerts, saving
    │   ├── quote-store.ts  #   latest price per instrument, with per-instrument listeners
    │   ├── process-tick.ts #   runs every rule against one new quote
    │   └── app-store.tsx   #   React hooks: useAppStore, useQuote, useNow, useAllQuotes, useIntraday, useDailyHistory(ies), useDayContext
    │
    └── components/         # React UI
        ├── Dashboard.tsx   #   overall page layout
        ├── SearchBox.tsx   #   accessible search combobox
        ├── ListTabs.tsx    #   watchlist tabs + rename / share / delete
        ├── Watchlist.tsx   #   tag filter, Pinned / divider / Watchlist sections
        ├── QuoteRow.tsx    #   one instrument row
        ├── Sparkline.tsx   #   today's price line in a row
        ├── RangeBar.tsx    #   day / 52-week range bar
        ├── PriceChart.tsx  #   chart for the selected instrument (Lightweight Charts); click to set an alert
        ├── ResearchPanel.tsx # collapsible Research panel with tabs
        ├── Movers.tsx      #   gainers / losers / most active
        ├── Heatmap.tsx     #   sector heatmap
        ├── Screener.tsx    #   screener form, results and saved screens
        ├── Change.tsx      #   signed % with ▲/▼
        ├── FeedBadge.tsx   #   Demo / Stale badge
        ├── StatusBar.tsx   #   market status, data source, storage warning
        ├── RuleList.tsx    #   alerts for the selected instrument
        ├── RuleEditor.tsx  #   add / edit alert dialog (conditions, chips, expiry, repeat)
        ├── CopyRuleDialog.tsx # pick a stock to copy an alert to
        ├── AllAlerts.tsx   #   every alert, filtered by list / tag / sector, with bulk actions
        ├── AlertToaster.tsx#   popups when alerts fire
        ├── AlertHistory.tsx#   list of fired alerts
        ├── NoteEditor.tsx  #   TipTap editor with toolbar and autosave
        ├── NoteView.tsx    #   read-only note, built as React elements (no HTML)
        ├── InstrumentNotes.tsx # notes panel for the selected instrument
        ├── ShareDialog.tsx #   make and copy a share link
        ├── SharedView.tsx  #   preview of a list someone shared with you
        ├── DataControls.tsx#   export / import backup
        ├── NotificationToggle.tsx # opt in to browser notifications
        ├── TextPromptDialog.tsx   # small one-field dialog (names, tags)
        ├── ConfirmDialog.tsx   # reusable "are you sure?" dialog
        ├── use-return-focus.ts # puts keyboard focus back after a dialog closes
        └── ResetDataButton.tsx
```

Every `*.ts` file in the non-UI folders has a matching `*.test.ts` file next to it, except the test helper `fixtures.test-util.ts` (`app-store.tsx` and `components/` are checked in the browser).

---

## 🏗 How it works (architecture)

The app is built in **layers**. The inner layers know nothing about React or the browser, which makes them easy to understand and test.

```mermaid
flowchart TD
    subgraph Browser["Your browser"]
        UI["components/*<br/>(React UI)"]
        Hooks["state/app-store.tsx<br/>(React hooks)"]
        Store["state/session.ts<br/>(app core, no React)"]
        Quotes["state/quote-store.ts<br/>(latest prices)"]
        Tick["state/process-tick.ts"]
        Eval["alerts/evaluator.ts"]
        Cond["alerts/conditions.ts<br/>(day context, value vs level)"]
        Feed["feed/provider.ts<br/>QuoteProvider interface"]
        Demo["feed/demo-provider.ts<br/>simulated prices"]
        Repo["storage/*<br/>Repository"]
        Research["research/*<br/>(movers, heatmap, screener, chart data)"]
        IDB[("IndexedDB")]
    end

    Demo -- implements --> Feed
    Feed -- "quote every 1.5 s" --> Store
    Store -- "new quote + rules" --> Tick
    Tick --> Eval
    Feed -- "daily history" --> Cond
    Cond --> Eval
    Eval -- "fired? → AlertEvent" --> Store
    Store -- "save watchlist / rules / history" --> Repo
    Repo --> IDB
    Store -- "every quote" --> Quotes
    Quotes -- "useQuote(id): only that row re-renders" --> Hooks
    Store -- "watchlist, alerts, history" --> Hooks
    Hooks --> UI
    Quotes -- "all quotes" --> Research
    Feed -- "daily history" --> Research
    Research --> UI
    UI -- "user actions (add, pin, save alert…)" --> Store
```

### What happens on every price update

1. The **demo provider** creates a new `Quote` for each instrument in your lists (or for every instrument while the Research panel is open).
2. The **session** (`state/session.ts`) receives it and puts it in the **quote store**. Only the row showing that instrument re-renders, through `useQuote(id)`.
3. The session calls **`processTick(rules, quote, now, ctxFor)`**, which runs **`evaluateRule`** for every alert on that instrument. Each condition is **measured** into a value and a level (`measure()` in `alerts/conditions.ts`): for a price alert that is the price and your threshold; for a moving-average alert it is the price and the average; for RSI it is the RSI and your level. Levels that need history come from a **day context** built once per instrument per day from completed daily candles (`ctxFor`). Expired alerts are skipped, and fired alerts with a repeat re-arm once their cooldown has passed.
4. If an alert's level was **crossed**, the evaluator returns an **`AlertEvent`**. The session then:
   - marks the rule as fired and saves it,
   - adds the event to the alert history and saves it,
   - shows a popup.
5. If nothing fired, the rest of the page does **not** re-render. Only the price row changes.

### What happens on page load

1. `openRepository()` tries to open IndexedDB. If that fails, it falls back to memory.
2. `loadUserState()` reads your watchlist, rules, history and last known prices. If anything fails, it starts empty and shows a warning instead of hanging.
3. Only after loading finishes does the search box enable. The session also ignores any action before then, so nothing you do can be lost or overwrite saved data.
4. The feed subscribes to the instruments in all your lists. Opening the Research panel widens this to every instrument (`session.setMarketWatch(true)`); closing it narrows it again.

---

## 🔑 Key concepts explained

### 1. Money is stored in **paise** (integers)

Computers store decimal numbers like `0.1 + 0.2` imprecisely (try it in a browser console: you get `0.30000000000000004`). For money that is unacceptable. So **every price and alert level is a whole number of paise**:

| Displayed | Stored |
|---|---|
| ₹1 | `100` |
| ₹4,123.50 | `412350` |

`parseRupees("4,123.50")` turns your typed text into `412350` **without any floating-point maths**. `formatINR(412350)` turns it back into `₹4,123.50` with Indian digit grouping (₹1,00,000.00). Formatting happens only in the UI.

### 2. Alerts fire on a **crossing**, not on a level

An alert "above ₹100" does **not** fire just because the price is above ₹100. It fires when the **previous** price was **below** ₹100 and the **new** price is **at or above** ₹100.

Every condition works the same way, because each one is turned into a **value** and a **level** (price vs ₹100, % change vs 2, RSI vs 70, volume vs 2× average…). The evaluator only looks at `value − level`:

```
previous < 0  AND  now >= 0   → fire  (direction "above")
previous > 0  AND  now <= 0   → fire  (direction "below")
```

If the data a condition needs is missing (no history yet, no volume figure), the reading is ignored and no baseline is kept, so it can't fire by surprise when the data appears.

Why? If you open the app and the price is already above your level, you don't want a surprise alert. The first price seen after loading only sets a **baseline**.

Once fired, the rule records `firedAt` and stays quiet until you press **Re-arm**, or until its **repeat** cooldown passes. A re-armed rule starts a fresh baseline, so it needs a new crossing. A rule past its **valid until** date is skipped.

### 3. Stale data is never trusted

A quote is **stale** if it is more than **10 seconds** old. Stale quotes:
- show a `Stale` badge,
- are **ignored** by the alert evaluator, so a frozen feed can't trigger a wrong alert.

### 4. The `QuoteProvider` interface is the plug for data

```ts
export interface QuoteProvider {
  readonly source: string;                          // shown in the UI
  subscribe(instrumentIds: string[],
            onQuote: (q: Quote) => void): () => void; // returns "unsubscribe"
  marketStatus(now: Date): MarketStatus;
  pause(): void;
  resume(): void;
}
```

The rest of the app only talks to this interface. The demo feed is one implementation; a real broker or data vendor could be another. See [Plugging in a real price source](#-plugging-in-a-real-price-source).

### 5. Storage behind a `Repository` interface

The app never touches IndexedDB directly. It calls a `Repository` (`src/storage/types.ts`) with methods for the watchlist, rules, history and cached quotes. There are two implementations:
- **`idb-repository.ts`**: real persistence. Database `market-watch`, **version 4**, with object stores `lists`, `rules`, `history`, `notes`, `settings` (active list, notifications, saved screens) and `quoteCache`, plus `holdings`, which is reserved for an upcoming feature. Upgrades run step by step in `upgrade()` (`case 0`, then `case 1`…), so a browser on an older version keeps all its data (version 3 moved the old single `watchlist` store into the first list; version 4 turned every saved alert and history entry into the condition format). Older backup files and share links are converted the same way when they're read. If another tab opens a newer version, this tab steps aside and shows a "Reload" banner.
- **`memory-repository.ts`**: a fallback that forgets everything on reload.

You can inspect the saved data yourself: open **DevTools → Application → IndexedDB → market-watch**.

### 6. Business logic lives outside React

Files in `domain`, `data`, `watchlist`, `notes`, `backup`, `share`, `research`, `feed`, `alerts`, `storage`, `state/session.ts` and `state/process-tick.ts` are **plain TypeScript**. They take inputs and return outputs. That is why they can be tested quickly without a browser, and why the React layer (`app-store.tsx` and `components/`) stays thin.

---

## 🧪 Testing

```sh
bun test
```

Expected result:

```
 252 pass
 0 fail
Ran 252 tests across 34 files.
```

| Test file | What it checks |
|---|---|
| `domain/money.test.ts` | parsing and formatting rupees; rejects bad input like `1,000.125` |
| `domain/time.test.ts` | times are always shown in IST |
| `data/catalog.test.ts` | search ranking (exact → prefix → name, NSE first) |
| `watchlist/ordering.test.ts` | add, remove, pin, unpin and move rules |
| `feed/demo-provider.test.ts` | ticks, pause/resume, unknown ids ignored (with fake timers) |
| `feed/freshness.test.ts` | the 10-second stale rule |
| `alerts/rules.test.ts` | creating, editing, re-arming and copying rules; % quick levels |
| `alerts/evaluator.test.ts` | crossings for each condition, baseline, stale and missing data, fire-once, expiry, repeat cooldown |
| `alerts/conditions.test.ts` | day context from history; measuring every condition; descriptions |
| `alerts/messages.test.ts`, `alerts/rule-form.test.ts` | alert wording and status lines; editor input and error messages |
| `alerts/groups.test.ts`, `alerts/legacy.test.ts` | All alerts filters; old alerts read as price conditions |
| `storage/repository.test.ts` | IndexedDB and memory storage (via `fake-indexeddb`) |
| `storage/load.test.ts` | startup never hangs when storage fails |
| `storage/migration.test.ts` | version-1, -2 and -3 databases upgrade to version 4 with their data kept (alerts and history become conditions); an old tab steps aside for a newer version |
| `feed/demo-history.test.ts` | seeded daily candles are repeatable, valid OHLCV and on weekdays |
| `state/quote-store.test.ts` | a price change notifies only that instrument's listeners |
| `state/session.test.ts` | loading, lists, feed subscription (including market watch), alerts firing once, condition alerts with the day context, bulk pause/delete and copy, notes, saved screens, import/export, the reset race |
| `watchlist/lists.test.ts`, `watchlist/tags.test.ts` | creating, renaming and deleting lists; parsing and filtering tags |
| `notes/note.test.ts` | only allowed note formatting is accepted |
| `backup/backup.test.ts` | backup files round-trip (every condition type); older files still import; bad, too-large or newer files are rejected |
| `share/snapshot.test.ts` | share links encode and decode; older links still open; size limit |
| `alerts/notify.test.ts` | notification titles and condition wording; when to show one |
| `research/indicators.test.ts` | sma, ema, rsi and vwap against known values |
| `research/universe.test.ts` | each company once (NSE preferred), no indices |
| `research/movers.test.ts`, `research/heatmap.test.ts` | ranking, ties, missing volume; sector averages and colour levels |
| `research/screener.test.ts`, `research/screen-form.test.ts` | every filter, AND logic, missing data excluded; saved-screen rules; bad form input blocks saving |
| `research/sparkline.test.ts`, `research/chart-data.test.ts` | no NaN on flat or short data; chart ranges, today's candle, averages |
| `state/process-tick.test.ts` | one quote evaluated against many rules |

The tests were written **before** the code they test (test-driven development). A good way to learn the codebase is to read a test file first, then its implementation.

The React components are checked by hand in the browser (see the [guided tour](#-a-guided-tour-using-the-app)). There are no automated UI tests yet.

---

## 🔌 Plugging in a real price source

1. Create a new file, for example `src/feed/my-provider.ts`, that exports an object implementing `QuoteProvider`. Look at `demo-provider.ts` as a template.
2. Convert the vendor's prices to **paise** and fill in every `Quote` field, including `source` and `feedMode` (`"live"`, `"delayed"` or `"demo"`).
3. Pass it to the store in `src/app/page.tsx`:
   ```tsx
   <AppStoreProvider provider={myProvider}>
     <Dashboard />
   </AppStoreProvider>
   ```
4. **Never put API keys or secrets in browser code.** Anything in `src/` that runs in the browser is visible to every visitor. If the vendor needs a secret, put it behind a small server-side relay (for example a Next.js Route Handler) that holds the key and forwards only prices.
5. Read the vendor's **terms**. Many exchanges and vendors restrict showing or sharing their data.

---

## 🩺 Troubleshooting

| Problem | Fix |
|---|---|
| `command not found: bun` | Close and reopen the terminal after installing Bun. On macOS/Linux, check that `~/.bun/bin` is on your `PATH`. |
| `command not found: node`, or Next.js says your Node version is too old | Install Node.js **20.9+** (`nvm install --lts`, or the installer from nodejs.org). |
| `Port 3000 is in use` | Use another port: `bun run dev --port 3001`. |
| `Cannot find module …` or odd install errors | Delete and reinstall: `rm -rf node_modules .next && bun install`. On Windows PowerShell: `Remove-Item -Recurse -Force node_modules, .next; bun install`. |
| Commands fail with "no package.json found" | You're in the wrong folder. `cd market-watch` first. |
| The app shows **"Not saved on this device"** | Your browser is blocking IndexedDB (common in private/incognito windows). Use a normal window. |
| All prices show **Stale** | The tab was hidden or your computer slept. Prices recover within 1–2 seconds of returning to the tab. |
| An alert didn't fire even though the price is past my level | Alerts fire only on a **crossing**. If the price was already past the level when you saved, it must first move back and then cross again. Also check the alert isn't **Paused**, **Expired** (past its **Valid until** date) or already **Fired** (press **Re-arm**). Moving-average, RSI, 52-week and volume alerts also need a few weeks of history. |
| I want to start fresh | Click **Reset local data**, or in DevTools go to Application → IndexedDB → delete `market-watch`. |
| Type errors in the editor about `bun:test` | Run `bun install` so `@types/bun` is present, then restart your editor's TypeScript server. |

---

## ❓ FAQ

**Is this real market data?**
No. It is a random walk around fixed starting prices. It is clearly labelled **Demo**.

**Does it send my data anywhere?**
No. There is no backend. Everything stays in your browser's IndexedDB.

**Will alerts work if I close the tab?**
No. Alerts are checked only while the page is open **and visible**. Background notifications are on the roadmap.

**Can I use npm or yarn instead of Bun?**
`npm install` and `npm run dev` will run the app, but the tests use Bun's built-in test runner (`bun test`), so Bun is needed for testing. Using Bun for everything is recommended because `bun.lock` pins the exact versions.

**Why is Next.js used for a single page with no server?**
It gives a great developer experience (fast refresh, TypeScript, Tailwind integration, optimised builds) and leaves room for a server relay for real data later.

**Can I deploy it?**
Yes. `bun run build` produces a static page, and it can be deployed to any host that supports Next.js (Vercel, Netlify and others). Keep the **Demo** labelling.

---

## 🚧 Known limitations and roadmap

### Current limitations
- Demo prices only. There is no real market data.
- Alerts work only while the tab is open and visible.
- If several tabs are open, each one checks alerts separately, so you may see duplicate popups.
- After you come back to a hidden tab, an alert may fire on the first fresh price if the price moved past the level while you were away.
- Importing a backup **replaces** everything; there is no merge yet.
- Share links hold at most about 8,000 characters. Long notes may not fit: leave notes out, or use Export instead.
- Browser notifications only appear while the page is open (in another tab or behind another window). They are not push notifications.
- Charts, movers, heatmap and screener use simulated history and prices, and cover only the app's ~45 demo stocks.
- Sparklines and the 1D chart show only prices seen during this visit; they start empty after a reload.
- While the Research panel is open, alerts are also checked for instruments that aren't in any list (only matters if you kept an alert after removing its stock). Otherwise an alert on a stock that isn't in any list (for example one made with **Copy to…**) is only checked once you add the stock to a list.
- Yesterday's high/low, 52-week, moving-average, RSI and volume alerts use simulated daily history, and only completed days (today's candle is left out of the levels).
- A repeating alert re-arms on the first price update after its cooldown, not exactly on the minute.
- Groups are views over lists, tags and sectors; they can't be named or saved.

### Planned next
- 💼 A holdings tracker and a demo corporate-actions calendar
- 📲 Installable app (PWA), command palette, theme toggle
- 📡 A real data provider behind a server relay

---

## 🏋️ Suggested exercises for learners

Ready to change some code? These exercises go roughly from easy to hard:

1. **Add an instrument.** Add a new stock and its base price to `src/data/catalog.ts`. Then add a test in `catalog.test.ts` that searches for it.
2. **Change the tick speed.** Make the demo feed tick every 1 second instead of 1.5 s (`demo-provider.ts`).
3. **Change the stale timeout** to 15 seconds. Which test breaks first? Update it.
4. **Show percentage only.** Add a toggle to show either the absolute change or the percentage change.
5. **Add a new alert condition**, for example "moves 2% from today's open". Add it to the `Condition` union in `src/alerts/conditions.ts`, start with a failing test in `conditions.test.ts`, then let TypeScript show you every `switch` that needs a new case.
6. **Add "Undo" to the alert-deleted flow:** show a toast with an Undo button for 5 seconds instead of (or after) the confirmation in `ConfirmDialog.tsx`.
7. **Add an EMA line to the chart:** `ema()` already exists in `src/research/indicators.ts`. Add a checkbox to `PriceChart.tsx` that draws a 20-day EMA next to the simple average.
8. **Write a new provider** that replays prices from a JSON file, and plug it in via `page.tsx`.

---

## 🤝 Contributing

1. Fork the repository and create a branch: `git checkout -b my-change`
2. Write a **failing test first**, then the code that makes it pass.
3. Make sure all checks are green:
   ```sh
   bun test && bun run lint && bunx tsc --noEmit && bun run build
   ```
4. Commit with a clear message and open a pull request explaining **what** changed and **why**.

House rules:
- Prices are always integer **paise**. Format them only in components.
- Keep business logic out of React and cover it with tests.
- Market data enters **only** through `QuoteProvider`.
- Anything simulated must stay labelled **Demo**.
- Next.js 16 differs from older versions. Check `node_modules/next/dist/docs/` before using an unfamiliar API, and never read the clock (`new Date()`) during a client component's render.

---

## 📖 Further reading

- Product spec: [`../spec.md`](../spec.md)
- Design document: [`../docs/superpowers/specs/2026-12-22-market-watch-design.md`](../docs/superpowers/specs/2026-12-22-market-watch-design.md)
- Build plan (task by task): [`../docs/superpowers/plans/2026-12-22-market-watch.md`](../docs/superpowers/plans/2026-12-22-market-watch.md)
- Feature roadmap (Phases 0–5): [`../docs/superpowers/plans/2026-12-22-roadmap.md`](../docs/superpowers/plans/2026-12-22-roadmap.md)
- Phase 2 plan (research and insight): [`../docs/superpowers/plans/2026-12-22-phase-2-research.md`](../docs/superpowers/plans/2026-12-22-phase-2-research.md)
- Phase 3 plan (smart alerts): [`../docs/superpowers/plans/2026-12-24-phase-3-smart-alerts.md`](../docs/superpowers/plans/2026-12-24-phase-3-smart-alerts.md)
- [Lightweight Charts docs](https://tradingview.github.io/lightweight-charts/)
- [Next.js docs](https://nextjs.org/docs) · [React docs](https://react.dev/) · [Tailwind CSS docs](https://tailwindcss.com/docs) · [Bun docs](https://bun.sh/docs) · [IndexedDB on MDN](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API) · [idb library](https://github.com/jakearchibald/idb)

---

<sub>Built for learning. Not affiliated with NSE, BSE or any broker. Nothing here is financial advice.</sub>
