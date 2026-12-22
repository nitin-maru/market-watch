"use client";

import { useRef } from "react";
import { useAppStore } from "@/state/app-store";

export function ResetDataButton() {
  const { resetAll } = useAppStore();
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button onClick={() => ref.current?.showModal()} className="rounded px-2 py-1 text-sm text-down underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
        Reset local data
      </button>
      <dialog ref={ref} aria-labelledby="reset-h" className="m-auto w-[min(24rem,calc(100vw-2rem))] rounded-xl border border-line bg-surface p-5 text-foreground backdrop:bg-black/40">
        <h2 id="reset-h" className="mb-4 font-semibold">Delete watchlist, rules and alert history from this browser?</h2>
        <div className="flex justify-end gap-2">
          <button onClick={() => ref.current?.close()} className="rounded-lg px-4 py-2 hover:bg-accent/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent" autoFocus>Cancel</button>
          <button onClick={async () => { await resetAll(); ref.current?.close(); }} className="rounded-lg bg-down px-4 py-2 font-medium text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2">Delete</button>
        </div>
      </dialog>
    </>
  );
}
