import { HISTORY_LIMIT, type UserData } from "@/storage/types";
import { firstIssue, userDataSchema } from "./schema";

export const BACKUP_FORMAT = "market-watch-backup";
/** 2: alerts carry a condition (version 1 files, with flat price levels, still import). */
export const BACKUP_VERSION = 2;
export const MAX_BACKUP_BYTES = 5_000_000;

export type BackupSummary = { lists: number; instruments: number; rules: number; history: number; notes: number; exportedAt: string };
export type ParsedBackup = { ok: true; data: UserData; summary: BackupSummary } | { ok: false; error: string };

/** The JSON text of a backup file. */
export function buildBackup(data: UserData, exportedAt: string): string {
  return JSON.stringify({ format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt, data }, null, 2);
}

export function backupFileName(exportedAt: string): string {
  return `market-watch-backup-${exportedAt.slice(0, 10)}.json`;
}

/** Validate an untrusted backup file. Nothing is written; the caller shows the summary and asks first. */
export function parseBackup(text: string): ParsedBackup {
  if (text.length > MAX_BACKUP_BYTES) return { ok: false, error: "This file is too large to be a Market Watch backup." };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: "This file isn't valid JSON." };
  }
  const env = raw as { format?: unknown; version?: unknown; exportedAt?: unknown; data?: unknown };
  if (!env || typeof env !== "object" || env.format !== BACKUP_FORMAT || typeof env.version !== "number") {
    return { ok: false, error: "This isn't a Market Watch backup file." };
  }
  if (env.version > BACKUP_VERSION) return { ok: false, error: "This backup was made by a newer version of Market Watch." };

  const parsed = userDataSchema.safeParse(env.data);
  if (!parsed.success) return { ok: false, error: `This backup has a problem: ${firstIssue(parsed.error)}` };

  const d = parsed.data;
  const history = [...d.history].sort((a, b) => b.at.localeCompare(a.at)).slice(0, HISTORY_LIMIT);
  const settings = { ...d.settings };
  if (settings.activeListId && !d.lists.some((l) => l.id === settings.activeListId)) delete settings.activeListId;
  const data: UserData = { lists: d.lists, rules: d.rules, history, notes: d.notes, settings };
  const instruments = new Set(d.lists.flatMap((l) => l.items.map((i) => i.instrumentId))).size;
  return {
    ok: true,
    data,
    summary: { lists: d.lists.length, instruments, rules: d.rules.length, history: history.length, notes: d.notes.length, exportedAt: typeof env.exportedAt === "string" ? env.exportedAt : "" },
  };
}
