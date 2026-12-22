"use client";

import { getInstrument } from "@/data/catalog";
import { noteId } from "@/notes/note";
import { useAppStore } from "@/state/app-store";
import { NoteEditor } from "./NoteEditor";

export function InstrumentNotes({ instrumentId }: { instrumentId: string }) {
  const { notes, saveNote } = useAppStore();
  const id = noteId.instrument(instrumentId);
  const symbol = getInstrument(instrumentId)?.symbol ?? instrumentId;
  return (
    <section aria-labelledby="notes-h" className="space-y-2">
      <h2 id="notes-h" className="font-semibold">Notes on {symbol}</h2>
      <NoteEditor key={id} label={`Notes on ${symbol}`} initial={notes[id]?.doc} onSave={(doc) => saveNote(id, doc)} />
      <p className="text-xs text-muted">Saved in this browser only. Shared only if you choose to include notes in a share link.</p>
    </section>
  );
}
