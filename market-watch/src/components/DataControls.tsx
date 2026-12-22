"use client";

import { useRef, useState } from "react";
import { backupFileName, buildBackup, parseBackup, type BackupSummary } from "@/backup/backup";
import type { UserData } from "@/storage/types";
import { useAppStore } from "@/state/app-store";
import { ConfirmDialog } from "./ConfirmDialog";

const link = "rounded px-2 py-1 text-sm underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Export a backup file, or replace everything from one. */
export function DataControls() {
  const { exportData, importData, ready } = useAppStore();
  const file = useRef<HTMLInputElement>(null);
  const importBtn = useRef<HTMLButtonElement>(null);
  const [pending, setPending] = useState<{ data: UserData; summary: BackupSummary }>();
  const [message, setMessage] = useState<{ ok: boolean; text: string }>();

  const doExport = () => {
    const at = new Date().toISOString();
    const url = URL.createObjectURL(new Blob([buildBackup(exportData(), at)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = backupFileName(at);
    a.click();
    URL.revokeObjectURL(url);
    setMessage({ ok: true, text: "Backup downloaded." });
  };

  const pick = async (f: File | undefined) => {
    if (file.current) file.current.value = ""; // allow picking the same file again
    if (!f) return;
    const r = parseBackup(await f.text());
    if (!r.ok) return setMessage({ ok: false, text: r.error });
    setMessage(undefined);
    setPending({ data: r.data, summary: r.summary });
  };

  const close = () => {
    setPending(undefined);
    requestAnimationFrame(() => importBtn.current?.focus());
  };

  const s = pending?.summary;
  return (
    <span className="flex flex-wrap items-center gap-1">
      <button className={link} onClick={doExport} disabled={!ready}>Export backup</button>
      <button ref={importBtn} className={link} onClick={() => file.current?.click()} disabled={!ready}>Import backup</button>
      <input ref={file} type="file" accept="application/json,.json" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
      <span aria-live="polite" className={`text-sm ${message?.ok ? "text-up" : "text-down"}`}>{message?.text}</span>
      {pending && s && (
        <ConfirmDialog
          title="Replace everything in this browser with this backup?"
          detail={`The backup${s.exportedAt ? ` from ${new Date(s.exportedAt).toLocaleString("en-IN")}` : ""} has ${plural(s.lists, "list")}, ${plural(s.instruments, "instrument")}, ${plural(s.rules, "alert")}, ${plural(s.notes, "note")} and ${plural(s.history, "history entry", "history entries")}. Your current data will be deleted. Export it first if you might want it back.`}
          confirmLabel="Replace my data"
          onConfirm={async () => {
            await importData(pending.data);
            setMessage({ ok: true, text: "Backup restored." });
            close();
          }}
          onCancel={close}
        />
      )}
    </span>
  );
}
