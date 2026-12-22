"use client";

import { useEffect, useRef, useState } from "react";

/** A modal yes/no question. Mount it only while it should be open. */
export function ConfirmDialog({ title, detail, confirmLabel, onConfirm, onCancel }: {
  title: string;
  detail?: string;
  confirmLabel: string;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  const confirm = async () => {
    setBusy(true);
    setError(false);
    try {
      await onConfirm();
    } catch {
      setError(true);
      setBusy(false);
    }
  };

  return (
    <dialog ref={ref} onClose={onCancel} aria-labelledby="confirm-h" aria-describedby={detail ? "confirm-d" : undefined} className="m-auto w-[min(24rem,calc(100vw-2rem))] rounded-xl border border-line bg-surface p-5 text-foreground backdrop:bg-black/40">
      <h2 id="confirm-h" className="font-semibold">{title}</h2>
      {detail && <p id="confirm-d" className="mt-1 text-sm text-muted">{detail}</p>}
      {error && <p role="alert" className="mt-2 text-sm text-down">That didn&apos;t work. Please try again.</p>}
      <div className="mt-4 flex justify-end gap-2">
        <button onClick={() => ref.current?.close()} className="rounded-lg px-4 py-2 hover:bg-accent/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent" autoFocus>Cancel</button>
        <button onClick={confirm} disabled={busy} className="rounded-lg bg-down px-4 py-2 font-medium text-white disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2">{confirmLabel}</button>
      </div>
    </dialog>
  );
}
