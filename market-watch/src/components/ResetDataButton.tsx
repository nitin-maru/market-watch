"use client";

import { useRef, useState } from "react";
import { useAppStore } from "@/state/app-store";
import { ConfirmDialog } from "./ConfirmDialog";

export function ResetDataButton() {
  const { resetAll } = useAppStore();
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const close = () => {
    setOpen(false);
    requestAnimationFrame(() => btn.current?.focus());
  };
  return (
    <>
      <button ref={btn} onClick={() => setOpen(true)} className="rounded px-2 py-1 text-sm text-down underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
        Reset local data
      </button>
      {open && (
        <ConfirmDialog
          title="Delete watchlist, rules and alert history from this browser?"
          detail="This can't be undone."
          confirmLabel="Delete"
          onConfirm={async () => {
            await resetAll();
            close();
          }}
          onCancel={close}
        />
      )}
    </>
  );
}
