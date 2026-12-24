import { z } from "zod";
import { instrumentId, levelSchema } from "@/backup/schema";
import type { AlertRule, Watchlist } from "@/domain/types";
import { noteDocSchema, noteId, type Note, type NoteDoc } from "@/notes/note";
import type { SharedLevel } from "@/state/session";
import { splitSections } from "@/watchlist/ordering";

/**
 * A share link carries a read-only snapshot in the URL fragment (`#s=…`).
 * Fragments are not sent to servers, but anyone holding the link can read it,
 * and it cannot be revoked or updated once sent.
 */

/** 2: levels carry a condition (version 1 links, with flat price levels, still open). */
export const SNAPSHOT_VERSION = 2;
export const MAX_SHARE_CHARS = 8000;

export type Snapshot = {
  v: 1 | 2;
  name: string;
  items: string[];
  levels?: SharedLevel[];
  notes?: Record<string, NoteDoc>;
};

const snapshotSchema = z.object({
  v: z.union([z.literal(1), z.literal(2)]),
  name: z.string().trim().min(1).max(60),
  items: z.array(instrumentId).max(500),
  levels: z.array(levelSchema).max(1000).optional(),
  notes: z.record(instrumentId, noteDocSchema).optional(),
});

/** Only what the user chose: the list's instruments, optionally their alert levels and instrument notes. */
export function buildSnapshot(list: Watchlist, rules: AlertRule[], notes: Note[], include: { levels: boolean; notes: boolean }): Snapshot {
  const { pinned, others } = splitSections(list.items);
  const items = [...pinned, ...others].map((i) => i.instrumentId);
  const listed = new Set(items);
  const snap: Snapshot = { v: 2, name: list.name, items };
  if (include.levels) {
    snap.levels = rules
      .filter((r) => listed.has(r.instrumentId))
      .map(({ instrumentId, kind, condition }) => ({ instrumentId, kind, condition: { ...condition } }));
  }
  if (include.notes) {
    snap.notes = Object.fromEntries(
      items.flatMap((id) => {
        const n = notes.find((x) => x.id === noteId.instrument(id));
        return n ? [[id, n.doc]] : [];
      }),
    );
  }
  return snap;
}

const toBase64Url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromBase64Url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

export function encodeSnapshot(snap: Snapshot): { ok: true; value: string } | { ok: false; error: string } {
  const tooLong = { ok: false as const, error: "This is too much to fit in a link. Leave out notes, or use Export instead." };
  const bytes = new TextEncoder().encode(JSON.stringify(snap));
  // Base64 grows 4/3: check before encoding so huge inputs are refused cheaply.
  if (Math.ceil((bytes.length * 4) / 3) > MAX_SHARE_CHARS) return tooLong;
  const value = toBase64Url(bytes);
  if (value.length > MAX_SHARE_CHARS) return { ok: false, error: "This is too much to fit in a link. Leave out notes, or use Export instead." };
  return { ok: true, value };
}

export function decodeSnapshot(value: string): { ok: true; snapshot: Snapshot } | { ok: false; error: string } {
  const damaged = { ok: false as const, error: "This share link is damaged or not supported." };
  if (value.length > MAX_SHARE_CHARS || !/^[A-Za-z0-9_-]+$/.test(value)) return damaged;
  let raw: unknown;
  try {
    raw = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(fromBase64Url(value)));
  } catch {
    return damaged;
  }
  const v = (raw as { v?: unknown } | null)?.v;
  if (typeof v === "number" && v > SNAPSHOT_VERSION) return { ok: false, error: "This share link was made by a newer version of Market Watch." };
  const parsed = snapshotSchema.safeParse(raw);
  return parsed.success ? { ok: true, snapshot: parsed.data as Snapshot } : damaged;
}

export function shareUrl(base: string, encoded: string): string {
  return `${base.split("#")[0]}#s=${encoded}`;
}

export function readShareFragment(hash: string): string | null {
  const m = /^#s=(.+)$/.exec(hash);
  return m ? m[1] : null;
}
