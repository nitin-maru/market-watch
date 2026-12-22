# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

A one-page demo site (`index.html`) showing off modern web platform features. Everything is in one file, with inline `<style>` and `<script>`. There are no dependencies, no build step, no package manager, no tests and no linter.

`index.html` is a local-only file: it is not in the GitHub repo, which contains only `market-watch/` (see below).

## Running

```
open index.html                  # open directly in the default browser
python3 -m http.server 8000      # or serve locally at http://localhost:8000
```

Demo in a current Chrome or Edge. Several features, such as anchor positioning, `::details-content` and invoker commands, are Chromium-first.

## Architecture

- **Each `<section class="demo">` shows off one feature**: container queries, `:has()`, popover plus anchor positioning plus dialog, view transitions, exclusive accordion, and a live feature-support table. Each section has an `id` that the header nav links to, so a new section needs a matching nav link.
- **Theming**: all colours come from custom properties in `:root`, built with `oklch()`, `color-mix()` and `light-dark()`. The theme toggle sets `data-theme="light|dark"` on `<html>`, which overrides `color-scheme`. Without it, the page follows the OS setting. Add new colours as tokens, not hard-coded values.
- **CSS uses native nesting** throughout. Keep new rules nested under their component.
- **Progressive enhancement is deliberate**: modern-only CSS sits behind `@supports`, as with scroll-driven animations and anchor positioning. The script adds JS fallbacks for invoker commands (`command`/`commandfor`) and for `closedby="any"` on the dialog. View transitions go through the `withTransition()` helper, which falls back to a plain call. Every feature must still work, without its effect, in browsers that lack it.
- **The "Support" table** is generated from the `features` array at the bottom of the script. When you add a feature demo, add a detection entry there too.
- **Animations** respect `prefers-reduced-motion`, which turns them all off. Don't bypass this.

## market-watch/

A separate app, unrelated to the demo page above: a Next.js (App Router) + TypeScript + Tailwind + Bun watchlist with price alerts, built from `spec.md`. Design, build plan and feature roadmap: `docs/superpowers/` (roadmap: `plans/2026-12-22-roadmap.md`).

```
cd market-watch && bun install
bun run dev | bun test | bun run lint | bun run build
```

- Next.js here is v16. Read `market-watch/node_modules/next/dist/docs/` before using unfamiliar APIs (see `market-watch/AGENTS.md`). Client components must not read the clock during render.
- Prices and thresholds are integer **paise** everywhere. Format only in components.
- Domain modules (`src/domain`, `data`, `watchlist`, `feed`, `alerts`, `storage`, `state/process-tick.ts`) stay free of React and are unit-tested with `bun test` (`fake-indexeddb` for storage). Write the test first.
- Market data enters only through the `QuoteProvider` interface (`src/feed/provider.ts`). The current source is a simulated demo feed and must stay labelled "Demo".

## Documentation exploration: use the `docs-explorer` subagent

For any documentation-related exploration, delegate to the **`docs-explorer`** subagent (`.claude/agents/docs-explorer.md`) instead of reading docs inline. That includes:

- finding what `spec.md`, the design doc, the plan or roadmap, the README or `AGENTS.md` say;
- looking up Next.js 16 APIs in `market-watch/node_modules/next/dist/docs/`;
- checking whether the docs match the code;
- listing which docs a change needs to update.

It is read-only and returns cited answers.

## Always update the README for new features

Every new feature, or change in behaviour, in `market-watch/` must update `market-watch/README.md` in the same branch and PR. Check each of these sections:

- ✨ Features;
- 🗺 A guided tour (add a step);
- 📁 Project structure (new files);
- 🧰 Tech stack (new dependencies);
- 🏗 How it works / 🔑 Key concepts (if the architecture changed);
- 🚧 Known limitations and roadmap (move shipped items out of "Planned next" and add new limits).

Use `docs-explorer` to find the affected sections. A feature isn't done until its README update is committed.
