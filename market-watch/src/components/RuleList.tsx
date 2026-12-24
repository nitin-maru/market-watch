"use client";

import { useRef, useState } from "react";
import { getInstrument } from "@/data/catalog";
import { describeCondition } from "@/alerts/conditions";
import { ruleStatus } from "@/alerts/messages";
import type { RuleForm } from "@/alerts/rule-form";
import { rebasePrice } from "@/alerts/rules";
import type { AlertRule } from "@/domain/types";
import { useAppStore, useNow, useQuote } from "@/state/app-store";
import { noteId } from "@/notes/note";
import { ConfirmDialog } from "./ConfirmDialog";
import { CopyRuleDialog } from "./CopyRuleDialog";
import { NoteEditor } from "./NoteEditor";
import { KIND_LABEL, RuleEditor } from "./RuleEditor";
import { useReturnFocus } from "./use-return-focus";

const btn = "rounded px-2 py-1 text-sm hover:bg-accent/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

/** A copied price alert opens in the editor for the other stock, at the same % distance from its price. */
function CopiedPriceEditor({ rule, to, onClose }: { rule: AlertRule; to: string; onClose: () => void }) {
  const from = useQuote(rule.instrumentId)?.price;
  const target = useQuote(to)?.price;
  const c = rule.condition;
  if (c.type !== "price") return null;
  const moved = from && target ? rebasePrice(c, from, target) : undefined;
  return (
    <RuleEditor
      instrumentId={to}
      defaults={{ kind: rule.kind, type: "price", direction: c.direction, price: moved ? (moved.threshold / 100).toFixed(2) : "", validUntil: rule.validUntil ?? "", repeat: rule.repeat ? (String(rule.repeat.cooldownMinutes) as RuleForm["repeat"]) : "" }}
      onClose={onClose}
    />
  );
}

export const ruleText = (r: Pick<AlertRule, "kind" | "condition">) => `${KIND_LABEL[r.kind]}: ${describeCondition(r.condition)}`;

export function RuleList({ instrumentId }: { instrumentId: string }) {
  const { rules, toggleRule, deleteRule, rearm, bookmarkRule, notes, saveNote, copyRule } = useAppStore();
  const now = useNow();
  const [copying, setCopying] = useState<AlertRule | null>(null);
  const [copiedPrice, setCopiedPrice] = useState<{ rule: AlertRule; to: string } | null>(null);
  const [copied, setCopied] = useState("");
  const [noteOpen, setNoteOpen] = useState<string>();
  const [editing, setEditing] = useState<AlertRule | "new" | null>(null);
  const [deleting, setDeleting] = useState<AlertRule | null>(null);
  const addBtn = useRef<HTMLButtonElement>(null);
  const focus = useReturnFocus(addBtn);
  const openEditor = (r: AlertRule | "new") => {
    focus.remember();
    setEditing(r);
  };
  const openCopy = (r: AlertRule) => {
    focus.remember();
    setCopying(r);
  };
  const askDelete = (r: AlertRule) => {
    focus.remember();
    setDeleting(r);
  };
  const mine = rules
    .filter((r) => r.instrumentId === instrumentId)
    .sort((a, b) => Number(b.bookmarked) - Number(a.bookmarked) || a.createdAt.localeCompare(b.createdAt));
  const symbol = getInstrument(instrumentId)?.symbol ?? instrumentId;

  return (
    <section aria-labelledby="rules-h" className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 id="rules-h" className="font-semibold">Alerts for {symbol}</h2>
        <button ref={addBtn} className="rounded-lg bg-accent px-3 py-1.5 text-sm font-medium text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2" onClick={() => openEditor("new")}>
          + Add alert
        </button>
      </div>
      {mine.length === 0 ? (
        <p className="text-sm text-muted">No alerts yet.</p>
      ) : (
        <ul className="space-y-2">
          {mine.map((r) => {
            const nid = noteId.rule(r.id);
            const ruleLabel = ruleText(r);
            const status = ruleStatus(r, now);
            return (
              <li key={r.id} className={`rounded-lg border border-line bg-surface px-3 py-2 ${!r.enabled ? "opacity-70" : ""}`}>
                <div className="flex flex-wrap items-baseline justify-between gap-1">
                  <span>
                    {r.bookmarked && <span aria-label="Bookmarked">🔖 </span>}
                    <span className="font-medium">{KIND_LABEL[r.kind]}</span> <span className="text-muted">{describeCondition(r.condition)}</span>
                  </span>
                  <span className={`text-xs font-semibold ${r.firedAt ? "text-accent" : "text-muted"}`}>{notes[nid] && <span className="font-normal">note · </span>}{status}</span>
                </div>
                <div className="mt-1 flex flex-wrap gap-1">
                  {r.firedAt ? (
                    <button className={btn} onClick={() => rearm(r.id)}>Re-arm</button>
                  ) : (
                    <button className={btn} onClick={() => toggleRule(r.id, !r.enabled)}>{r.enabled ? "Pause" : "Resume"}</button>
                  )}
                  <button className={btn} onClick={() => openEditor(r)}>Edit</button>
                  <button className={btn} aria-pressed={r.bookmarked} onClick={() => bookmarkRule(r.id, !r.bookmarked)}>{r.bookmarked ? "Unbookmark" : "Bookmark"}</button>
                  <button className={btn} aria-expanded={noteOpen === r.id} onClick={() => setNoteOpen(noteOpen === r.id ? undefined : r.id)}>Note</button>
                  <button className={btn} onClick={() => openCopy(r)}>Copy to…</button>
                  <button className={btn} onClick={() => askDelete(r)}>Delete</button>
                </div>
                {noteOpen === r.id && (
                  <div className="mt-2">
                    <NoteEditor key={nid} label={`Note on alert: ${ruleLabel}`} initial={notes[nid]?.doc} onSave={(doc) => saveNote(nid, doc)} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {editing && (
        <RuleEditor
          instrumentId={instrumentId}
          rule={editing === "new" ? undefined : editing}
          onClose={() => {
            setEditing(null);
            focus.restore();
          }}
        />
      )}
      <p aria-live="polite" className="text-sm text-muted empty:hidden">{copied}</p>
      {copying && (
        <CopyRuleDialog
          rule={copying}
          onPick={(to) => {
            const sym = getInstrument(to)?.symbol ?? to;
            if (copying.condition.type === "price") setCopiedPrice({ rule: copying, to });
            else if (copyRule(copying.id, to)) setCopied(`Copied to ${sym}. It's listed under All alerts.`);
          }}
          onClose={() => {
            setCopying(null);
            focus.restore();
          }}
        />
      )}
      {copiedPrice && (
        <CopiedPriceEditor
          rule={copiedPrice.rule}
          to={copiedPrice.to}
          onClose={() => {
            setCopiedPrice(null);
            focus.restore();
          }}
        />
      )}
      {deleting && (
        <ConfirmDialog
          title={`Delete this alert for ${symbol}?`}
          detail={`${ruleText(deleting)}. This can't be undone.`}
          confirmLabel="Delete alert"
          onConfirm={() => {
            deleteRule(deleting.id);
            setDeleting(null);
            focus.restore(); // the row is gone, so focus lands on "+ Add alert"
          }}
          onCancel={() => {
            setDeleting(null);
            focus.restore();
          }}
        />
      )}
    </section>
  );
}
