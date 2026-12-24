"use client";

import { useState } from "react";
import { useAppStore } from "@/state/app-store";
import { splitSections } from "@/watchlist/ordering";
import { AlertHistory } from "./AlertHistory";
import { AlertToaster } from "./AlertToaster";
import { DataControls } from "./DataControls";
import { InstrumentNotes } from "./InstrumentNotes";
import { ListTabs } from "./ListTabs";
import { NotificationToggle } from "./NotificationToggle";
import { PriceChart } from "./PriceChart";
import { AllAlerts } from "./AllAlerts";
import { ResearchPanel } from "./ResearchPanel";
import { ResetDataButton } from "./ResetDataButton";
import { RuleList } from "./RuleList";
import { SearchBox } from "./SearchBox";
import { SharedView } from "./SharedView";
import { StatusBar } from "./StatusBar";
import { Watchlist } from "./Watchlist";

export function Dashboard() {
  const { watchlist, activeListId } = useAppStore();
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
        <SharedView />
        <SearchBox onAdded={setPicked} />
      </header>
      <main className="grid flex-1 content-start items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-3">
          <ListTabs />
          <Watchlist key={activeListId} selected={selected} onSelect={setPicked} />
        </div>
        <div className="min-w-0 space-y-6">
          {selected && <PriceChart key={`chart:${selected}`} instrumentId={selected} />}
          {selected && <RuleList key={selected} instrumentId={selected} />}
          {selected && <InstrumentNotes instrumentId={selected} />}
          <AlertHistory />
        </div>
      </main>
      <AllAlerts onSelect={setPicked} />
      <ResearchPanel onSelect={setPicked} />
      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-xs text-muted">
        <p>Informational only. Alerts use observed demo feed updates, may be delayed or missed, and are not orders.</p>
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <NotificationToggle />
          <DataControls />
          <ResetDataButton />
        </span>
      </footer>
      <AlertToaster />
    </div>
  );
}
