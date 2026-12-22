"use client";

import { useRef, useState } from "react";
import { useAppStore } from "@/state/app-store";
import { MAX_LISTS } from "@/watchlist/lists";
import { ConfirmDialog } from "./ConfirmDialog";
import { ShareDialog } from "./ShareDialog";
import { TextPromptDialog } from "./TextPromptDialog";
import { useReturnFocus } from "./use-return-focus";

const small = "rounded px-2 py-1 text-xs text-muted hover:bg-accent/10 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

/** Kite-style watchlist switcher, plus actions for the active list. */
export function ListTabs() {
  const { lists, activeListId, selectList, createList, renameList, deleteList, ready } = useAppStore();
  const [dialog, setDialog] = useState<"new" | "rename" | "delete" | "share" | null>(null);
  const newBtn = useRef<HTMLButtonElement>(null);
  const focus = useReturnFocus(newBtn);
  const active = lists.find((l) => l.id === activeListId);
  if (!ready || !active) return null;

  const open = (d: NonNullable<typeof dialog>) => {
    focus.remember();
    setDialog(d);
  };
  const close = () => {
    setDialog(null);
    focus.restore();
  };

  return (
    <div className="space-y-1">
      <nav aria-label="Watchlists" className="-mx-1 flex items-center gap-1 overflow-x-auto px-1 pb-1">
        {lists.map((l) => (
          <button
            key={l.id}
            onClick={() => selectList(l.id)}
            aria-current={l.id === activeListId ? "true" : undefined}
            className={`shrink-0 rounded-full border px-3 py-1 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
              l.id === activeListId ? "border-accent bg-accent text-white" : "border-line bg-surface hover:border-accent"
            }`}
          >
            {l.name}
            <span className="sr-only"> ({l.items.length} instruments)</span>
          </button>
        ))}
        <button ref={newBtn} onClick={() => open("new")} disabled={lists.length >= MAX_LISTS} className="shrink-0 rounded-full border border-dashed border-line px-3 py-1 text-sm text-muted hover:border-accent hover:text-foreground disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent" title={lists.length >= MAX_LISTS ? `Up to ${MAX_LISTS} lists` : undefined}>
          + New list
        </button>
      </nav>
      <div className="flex flex-wrap items-center gap-1">
        <button className={small} onClick={() => open("rename")}>Rename<span className="sr-only"> {active.name}</span></button>
        <button className={small} onClick={() => open("share")} disabled={active.items.length === 0}>Share<span className="sr-only"> {active.name}</span></button>
        {lists.length > 1 && <button className={small} onClick={() => open("delete")}>Delete list<span className="sr-only"> {active.name}</span></button>}
      </div>

      {dialog === "new" && (
        <TextPromptDialog title="New watchlist" label="Name" hint="For example: Banks, Long term, IT" submitLabel="Create" onSubmit={createList} onClose={close} />
      )}
      {dialog === "rename" && (
        <TextPromptDialog title="Rename watchlist" label="Name" initial={active.name} submitLabel="Save" onSubmit={(name) => renameList(active.id, name)} onClose={close} />
      )}
      {dialog === "delete" && (
        <ConfirmDialog
          title={`Delete the list “${active.name}”?`}
          detail="Your alerts and notes are kept, but alerts on instruments that aren't in another list stop being checked until you add them again. This can't be undone."
          confirmLabel="Delete list"
          onConfirm={() => {
            deleteList(active.id);
            close();
          }}
          onCancel={close}
        />
      )}
      {dialog === "share" && <ShareDialog list={active} onClose={close} />}
    </div>
  );
}
