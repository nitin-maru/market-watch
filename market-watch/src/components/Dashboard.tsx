"use client";

import { useState } from "react";
import { useAppStore } from "@/state/app-store";
import { splitSections } from "@/watchlist/ordering";
import { AlertHistory } from "./AlertHistory";
import { AlertToaster } from "./AlertToaster";
import { ResetDataButton } from "./ResetDataButton";
import { RuleList } from "./RuleList";
import { SearchBox } from "./SearchBox";
import { StatusBar } from "./StatusBar";
import { Watchlist } from "./Watchlist";

export function Dashboard() {
  const { watchlist } = useAppStore();
  const [picked, setPicked] = useState<string>();
  // Fall back to the first watched instrument if the pick was removed.
  const { pinned, others } = splitSections(watchlist);
  const first = (pinned[0] ?? others[0])?.instrumentId;
  const selected = picked && watchlist.some((w) => w.instrumentId === picked) ? picked : first;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 px-3 py-4 sm:px-6">
      <header className="space-y-3">
        <h1 className="text-2xl font-bold tracking-tight">Market Watch</h1>
        <StatusBar />
        <SearchBox onAdded={setPicked} />
      </header>
      <main className="grid flex-1 content-start items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Watchlist selected={selected} onSelect={setPicked} />
        <div className="space-y-6">
          {selected && <RuleList key={selected} instrumentId={selected} />}
          <AlertHistory />
        </div>
      </main>
      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-xs text-muted">
        <p>Informational only. Alerts use observed demo feed updates, may be delayed or missed, and are not orders.</p>
        <ResetDataButton />
      </footer>
      <AlertToaster />
    </div>
  );
}
