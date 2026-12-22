"use client";

import { useEffect, useRef } from "react";
import { alertTitle } from "@/alerts/rules";
import { getInstrument } from "@/data/catalog";
import { formatINR } from "@/domain/money";
import { formatTimeIST } from "@/domain/time";
import type { AlertEvent } from "@/domain/types";
import { useAppStore } from "@/state/app-store";
import { KIND_LABEL } from "./RuleEditor";

const AUTO_DISMISS_MS = 8000;

function Toast({ e, onDismiss }: { e: AlertEvent; onDismiss: () => void }) {
  // The parent re-renders every second; keep the timer tied to this toast only.
  const dismissRef = useRef(onDismiss);
  useEffect(() => {
    dismissRef.current = onDismiss;
  });
  useEffect(() => {
    const id = setTimeout(() => dismissRef.current(), AUTO_DISMISS_MS);
    return () => clearTimeout(id);
  }, [e.id]);
  const symbol = getInstrument(e.instrumentId)?.symbol ?? e.instrumentId;
  return (
    <div className="pointer-events-auto rounded-xl border border-accent bg-surface p-3 shadow-lg motion-safe:animate-[toast-in_200ms_ease-out]">
      <div className="flex items-start justify-between gap-3">
        <p className="font-semibold">{alertTitle(e.kind)}</p>
        <button onClick={onDismiss} aria-label="Dismiss alert" className="rounded px-1 text-muted hover:bg-accent/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">✕</button>
      </div>
      <p className="text-sm">
        {symbol} · {KIND_LABEL[e.kind]} {e.direction === "above" ? "≥" : "≤"} {formatINR(e.threshold)}
      </p>
      <p className="text-sm text-muted">
        Observed {formatINR(e.price)} at {formatTimeIST(e.at)} IST
      </p>
    </div>
  );
}

export function AlertToaster() {
  const { toasts, dismissToast } = useAppStore();
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-3 bottom-3 z-50 ml-auto flex max-w-sm flex-col gap-2">
      {toasts.map((e) => (
        <Toast key={e.id} e={e} onDismiss={() => dismissToast(e.id)} />
      ))}
    </div>
  );
}
