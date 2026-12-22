"use client";

import { useEffect, useState } from "react";
import { getInstrument } from "@/data/catalog";
import { formatINR } from "@/domain/money";
import { decodeSnapshot, readShareFragment, type Snapshot } from "@/share/snapshot";
import { useAppStore } from "@/state/app-store";
import { noteId } from "@/notes/note";
import { NoteView } from "./NoteView";
import { KIND_LABEL } from "./RuleEditor";

type View = { kind: "none" } | { kind: "error"; error: string } | { kind: "snapshot"; snapshot: Snapshot } | { kind: "added"; name: string };

function readHash(): View {
  const enc = readShareFragment(location.hash);
  if (!enc) return { kind: "none" };
  const r = decodeSnapshot(enc);
  return r.ok ? { kind: "snapshot", snapshot: r.snapshot } : { kind: "error", error: r.error };
}

const clearHash = () => history.replaceState(null, "", location.pathname + location.search);

/** Shows a list someone shared (`#s=…` in the URL), read-only, with an option to copy it into your lists. */
export function SharedView() {
  const { addSharedList, saveNote, notes, ready } = useAppStore();
  const [view, setView] = useState<View>({ kind: "none" });
  const [error, setError] = useState<string>();

  useEffect(() => {
    // The fragment only exists in the browser; read it after mount and whenever it changes.
    const sync = () => setView(readHash());
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);

  if (view.kind === "none") return null;
  const box = "rounded-lg border border-accent/50 bg-accent/5 p-4";
  const closeBtn = (
    <button onClick={() => { clearHash(); setView({ kind: "none" }); }} className="rounded-lg px-3 py-1.5 text-sm hover:bg-accent/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
      Close
    </button>
  );

  if (view.kind === "error") {
    return <section role="alert" className={box}><p className="text-sm">{view.error}</p><div className="mt-2">{closeBtn}</div></section>;
  }
  if (view.kind === "added") {
    return (
      <section role="status" className={box}>
        <p className="text-sm">Added as your list “{view.name}”.</p>
        <div className="mt-2">{closeBtn}</div>
      </section>
    );
  }

  const s = view.snapshot;
  const add = () => {
    const r = addSharedList(s.name, s.items, s.levels ?? []);
    if (!r.ok) return setError(r.error);
    // Shared notes fill gaps only: your own notes are never overwritten.
    for (const [id, doc] of Object.entries(s.notes ?? {})) if (!notes[noteId.instrument(id)]) saveNote(noteId.instrument(id), doc);
    clearHash();
    setView({ kind: "added", name: r.name });
  };

  return (
    <section aria-labelledby="shared-h" className={box}>
      <h2 id="shared-h" className="font-semibold">Shared list: {s.name}</h2>
      <p className="mt-1 text-xs text-muted">Read-only snapshot from a link. Anyone with this link can see it. Nothing is saved unless you add it.</p>
      {s.items.length === 0 ? (
        <p className="mt-3 text-sm text-muted">This shared list is empty.</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {s.items.map((id) => {
            const inst = getInstrument(id);
            const levels = (s.levels ?? []).filter((l) => l.instrumentId === id);
            const note = s.notes?.[id];
            return (
              <li key={id} className="rounded border border-line bg-surface px-3 py-2">
                <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                  <span><span className="font-semibold">{inst?.symbol ?? id}</span> <span className="text-xs text-muted">{inst?.exchange}</span></span>
                  <span className="truncate text-sm text-muted">{inst?.name ?? "Not in this app's instrument list"}</span>
                </div>
                {levels.length > 0 && (
                  <ul className="mt-1 text-sm">
                    {levels.map((l, i) => (
                      <li key={i}>{KIND_LABEL[l.kind]} {l.direction === "above" ? "≥" : "≤"} <span className="font-mono tabular-nums">{formatINR(l.threshold)}</span></li>
                    ))}
                  </ul>
                )}
                {note && <div className="mt-2 border-t border-line pt-2"><NoteView doc={note} /></div>}
              </li>
            );
          })}
        </ul>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-down">{error}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        <button onClick={add} disabled={!ready} className="rounded-lg bg-accent px-3 py-1.5 text-sm font-medium text-white disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2">
          Add to my lists{s.levels?.length ? " with alerts" : ""}
        </button>
        {closeBtn}
      </div>
    </section>
  );
}
