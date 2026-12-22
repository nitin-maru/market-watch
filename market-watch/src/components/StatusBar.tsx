"use client";

import { useAppStore, useMarketStatus } from "@/state/app-store";

export function StatusBar() {
  const { source, persistent, ready, needsReload } = useAppStore();
  const marketStatus = useMarketStatus();
  return (
    <div className="space-y-2">
      <p className="text-sm text-muted">
        <span className="font-medium text-foreground">{marketStatus.label}</span> · {source}
      </p>
      {ready && !persistent && (
        <p role="alert" className="rounded border border-warn bg-warn/10 px-3 py-2 text-sm">
          Not saved on this device — your browser blocked local storage.
        </p>
      )}
      {needsReload && (
        <p role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded border border-warn bg-warn/10 px-3 py-2 text-sm">
          <span>Market Watch was updated in another tab. Reload to keep saving changes.</span>
          <button onClick={() => location.reload()} className="rounded-lg bg-accent px-3 py-1 font-medium text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2">Reload</button>
        </p>
      )}
    </div>
  );
}
