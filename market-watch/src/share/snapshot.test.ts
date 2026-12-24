import { test, expect } from "bun:test";
import { buildSnapshot, decodeSnapshot, encodeSnapshot, readShareFragment, shareUrl, MAX_SHARE_CHARS, type Snapshot } from "./snapshot";
import type { AlertRule, Watchlist } from "@/domain/types";
import type { Note } from "@/notes/note";

const T = "2026-12-22T05:00:00.000Z";
const list: Watchlist = { id: "a", name: "Tech picks ₹", position: 0, createdAt: T, items: [
  { instrumentId: "NSE:INFY", pinned: false, position: 0 },
  { instrumentId: "NSE:TCS", pinned: true, pinnedAt: T, position: 0 },
] };
const rules: AlertRule[] = [
  { id: "r1", instrumentId: "NSE:TCS", kind: "target", condition: { type: "price", direction: "above", threshold: 450000 }, enabled: true, bookmarked: false, createdAt: T, firedAt: T },
  { id: "r2", instrumentId: "NSE:SBIN", kind: "stopLoss", condition: { type: "price", direction: "below", threshold: 90000 }, enabled: true, bookmarked: false, createdAt: T },
];
/** Encode raw JSON as a link would carry it (bypassing buildSnapshot). */
const enc = (x: unknown) => btoa(JSON.stringify(x)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const notes: Note[] = [
  { id: "instrument:NSE:TCS", doc: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Results on Friday" }] }] }, updatedAt: T },
  { id: "instrument:NSE:SBIN", doc: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "not in list" }] }] }, updatedAt: T },
  { id: "rule:r1", doc: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "private rule note" }] }] }, updatedAt: T },
];

test("buildSnapshot shares only what was chosen, in display order", () => {
  expect(buildSnapshot(list, rules, notes, { levels: false, notes: false })).toEqual({ v: 2, name: "Tech picks ₹", items: ["NSE:TCS", "NSE:INFY"] });
  const full = buildSnapshot(list, rules, notes, { levels: true, notes: true });
  expect(full.levels).toEqual([{ instrumentId: "NSE:TCS", kind: "target", condition: { type: "price", direction: "above", threshold: 450000 } }]); // only listed instruments, no ids or state
  expect(Object.keys(full.notes!)).toEqual(["NSE:TCS"]); // instrument notes for listed items only; rule notes never
});

test("encode → decode round-trips, including non-ASCII text", () => {
  const snap = buildSnapshot(list, rules, notes, { levels: true, notes: true });
  const enc = encodeSnapshot(snap);
  expect(enc.ok).toBe(true);
  if (!enc.ok) return;
  expect(enc.value).toMatch(/^[A-Za-z0-9_-]+$/); // URL-safe base64, no padding
  expect(decodeSnapshot(enc.value)).toEqual({ ok: true, snapshot: snap });
});

test("encodeSnapshot refuses links that would be too long", () => {
  const huge: Snapshot = { v: 1, name: "Big", items: ["NSE:TCS"], notes: { "NSE:TCS": { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "x".repeat(MAX_SHARE_CHARS) }] }] } } };
  expect(encodeSnapshot(huge)).toEqual({ ok: false, error: "This is too much to fit in a link. Leave out notes, or use Export instead." });
});

test("decodeSnapshot rejects tampered or unsupported links", () => {
  const fail = { ok: false as const, error: "This share link is damaged or not supported." };
  expect(decodeSnapshot("%%%")).toEqual(fail);
  expect(decodeSnapshot(enc({ v: 3, name: "x", items: [] }))).toEqual({ ok: false, error: "This share link was made by a newer version of Market Watch." });
  expect(decodeSnapshot(enc({ v: 1, name: "x", items: ["<script>"] }))).toEqual(fail);
  expect(decodeSnapshot(enc({ v: 1, name: "x", items: ["NSE:TCS"], notes: { "NSE:TCS": { type: "doc", content: [{ type: "html" }] } } }))).toEqual(fail);
  expect(decodeSnapshot("A".repeat(MAX_SHARE_CHARS + 1))).toEqual(fail);
});

test("share links live in the URL fragment", () => {
  expect(shareUrl("https://example.com/app/", "abc")).toBe("https://example.com/app/#s=abc");
  expect(readShareFragment("#s=abc")).toBe("abc");
  expect(readShareFragment("#other")).toBeNull();
  expect(readShareFragment("")).toBeNull();
});

test("very large snapshots are refused before encoding (no crash)", () => {
  const notes = Object.fromEntries(Array.from({ length: 300 }, (_, i) => [`NSE:X${i}`, { type: "doc" as const, content: [{ type: "paragraph" as const, content: [{ type: "text" as const, text: "y".repeat(19_000) }] }] }]));
  expect(encodeSnapshot({ v: 1, name: "Huge", items: [], notes }).ok).toBe(false);
});

test("old v1 link with flat levels decodes to price conditions", () => {
  const old = { v: 1, name: "Old", items: ["NSE:TCS"], levels: [{ instrumentId: "NSE:TCS", kind: "target", direction: "above", threshold: 450000 }] };
  const r = decodeSnapshot(enc(old));
  expect(r.ok).toBe(true);
  if (r.ok) expect(r.snapshot.levels).toEqual([{ instrumentId: "NSE:TCS", kind: "target", condition: { type: "price", direction: "above", threshold: 450000 } }]);
});

test("buildSnapshot carries non-price conditions", () => {
  const rsiRule: AlertRule = { ...rules[0], condition: { type: "rsiLevel", direction: "below", level: 30 } };
  const snap = buildSnapshot(list, [rsiRule], [], { levels: true, notes: false });
  expect(snap.levels).toEqual([{ instrumentId: "NSE:TCS", kind: "target", condition: { type: "rsiLevel", direction: "below", level: 30 } }]);
  const back = decodeSnapshot((encodeSnapshot(snap) as { value: string }).value);
  expect(back.ok && back.snapshot.levels).toEqual(snap.levels!);
});

test("a level with an unknown condition type is rejected", () => {
  const bad = { v: 2, name: "x", items: ["NSE:TCS"], levels: [{ instrumentId: "NSE:TCS", kind: "target", condition: { type: "moonPhase" } }] };
  expect(decodeSnapshot(enc(bad)).ok).toBe(false);
});
