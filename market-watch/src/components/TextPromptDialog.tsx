"use client";

import { useEffect, useRef, useState } from "react";

const field = "w-full rounded-lg border border-line bg-surface px-3 py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

/** A one-field modal form (list names, tags). Mount only while open. `onSubmit` returns an error to keep it open. */
export function TextPromptDialog({ title, label, hint, initial = "", submitLabel, onSubmit, onClose }: {
  title: string;
  label: string;
  hint?: string;
  initial?: string;
  submitLabel: string;
  onSubmit: (value: string) => { ok: true } | { ok: false; error: string };
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(initial);
  const [error, setError] = useState<string>();

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    input.current?.select();
  }, []);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const r = onSubmit(value);
    if (r.ok) ref.current?.close();
    else setError(r.error);
  };

  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="prompt-h" className="m-auto w-[min(24rem,calc(100vw-2rem))] rounded-xl border border-line bg-surface p-0 text-foreground backdrop:bg-black/40">
      <form onSubmit={submit} className="space-y-3 p-5">
        <h2 id="prompt-h" className="text-lg font-semibold">{title}</h2>
        <label className="block space-y-1">
          <span className="text-sm font-medium">{label}</span>
          <input
            ref={input}
            className={field}
            value={value}
            onChange={(e) => { setValue(e.target.value); setError(undefined); }}
            aria-invalid={!!error}
            aria-describedby="prompt-msg"
          />
        </label>
        <p id="prompt-msg" aria-live="polite" className="min-h-5 text-sm">
          {error ? <span className="text-down">{error}</span> : hint && <span className="text-muted">{hint}</span>}
        </p>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => ref.current?.close()} className="rounded-lg px-4 py-2 hover:bg-accent/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">Cancel</button>
          <button type="submit" className="rounded-lg bg-accent px-4 py-2 font-medium text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2">{submitLabel}</button>
        </div>
      </form>
    </dialog>
  );
}
