"use client";

import { useEffect, useRef, useState } from "react";
import type { Watchlist } from "@/domain/types";
import { buildSnapshot, encodeSnapshot, shareUrl } from "@/share/snapshot";
import { useAppStore } from "@/state/app-store";

/** Make a read-only share link for one list. Mount only while open. */
export function ShareDialog({ list, onClose }: { list: Watchlist; onClose: () => void }) {
  const { rules, notes } = useAppStore();
  const ref = useRef<HTMLDialogElement>(null);
  const [levels, setLevels] = useState(false);
  const [withNotes, setWithNotes] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  const enc = encodeSnapshot(buildSnapshot(list, rules, Object.values(notes), { levels, notes: withNotes }));
  // location is only read in the browser (this dialog never renders on the server).
  const url = enc.ok ? shareUrl(location.href, enc.value) : "";

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  const check = "size-4 accent-[var(--accent)]";
  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="share-h" className="m-auto w-[min(30rem,calc(100vw-2rem))] rounded-xl border border-line bg-surface p-5 text-foreground backdrop:bg-black/40">
      <h2 id="share-h" className="text-lg font-semibold">Share “{list.name}”</h2>
      <p className="mt-1 text-sm text-muted">Makes a read-only link with this list&apos;s {list.items.length} instrument{list.items.length === 1 ? "" : "s"}. Prices aren&apos;t included.</p>

      <fieldset className="mt-4 space-y-2">
        <legend className="text-sm font-medium">Also include</legend>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className={check} checked={levels} onChange={(e) => { setLevels(e.target.checked); setCopied(false); }} />
          My alert levels for these instruments
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className={check} checked={withNotes} onChange={(e) => { setWithNotes(e.target.checked); setCopied(false); }} />
          My notes on these instruments
        </label>
      </fieldset>

      <p role="note" className="mt-4 rounded border border-warn bg-warn/10 px-3 py-2 text-sm">
        <strong>Anyone with this link can see what you include.</strong> A link can&apos;t be changed or withdrawn after you send it, and it may be kept in browser history or chat apps.
      </p>

      {enc.ok ? (
        <label className="mt-4 block space-y-1">
          <span className="text-sm font-medium">Link</span>
          <input readOnly value={url} onFocus={(e) => e.currentTarget.select()} className="w-full truncate rounded-lg border border-line bg-background px-3 py-2 font-mono text-xs" />
        </label>
      ) : (
        <p role="alert" className="mt-4 text-sm text-down">{enc.error}</p>
      )}

      <div className="mt-4 flex items-center justify-end gap-2">
        <span aria-live="polite" className="mr-auto text-sm text-up">{copied ? "Link copied." : ""}</span>
        <button onClick={() => ref.current?.close()} className="rounded-lg px-4 py-2 hover:bg-accent/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">Close</button>
        <button onClick={copy} disabled={!enc.ok} className="rounded-lg bg-accent px-4 py-2 font-medium text-white disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2" autoFocus>Copy link</button>
      </div>
    </dialog>
  );
}
