"use client";

import { useAppStore } from "@/state/app-store";

export function StatusBar() {
  const { marketStatus, source, persistent, ready } = useAppStore();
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
    </div>
  );
}
