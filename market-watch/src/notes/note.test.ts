import { test, expect } from "bun:test";
import { isEmptyNote, noteToPlainText, parseNoteDoc, noteId, MAX_NOTE_TEXT, type NoteDoc } from "./note";

const doc: NoteDoc = {
  type: "doc",
  content: [
    { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Plan" }] },
    { type: "paragraph", content: [{ type: "text", text: "Buy ", marks: [{ type: "bold" }] }, { type: "text", text: "below 4,000", marks: [{ type: "italic" }, { type: "code" }] }] },
    { type: "bulletList", content: [{ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "one" }] }] }] },
    { type: "orderedList", attrs: { start: 1 }, content: [{ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "two" }] }] }] },
    { type: "codeBlock", attrs: { language: null }, content: [{ type: "text", text: "x = 1" }] },
    { type: "horizontalRule" },
    { type: "paragraph", content: [{ type: "text", text: "a" }, { type: "hardBreak" }, { type: "text", text: "b" }] },
  ],
};

test("parseNoteDoc accepts every formatting the spec lists", () => {
  expect(parseNoteDoc(doc)).toEqual(doc);
});

test("parseNoteDoc rejects anything outside the allow-list", () => {
  const bad = [
    { type: "doc", content: [{ type: "html", text: "<script>alert(1)</script>" }] },
    { type: "doc", content: [{ type: "heading", attrs: { level: 4 }, content: [] }] },
    { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "x", marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }] }] }] },
    { type: "paragraph", content: [] },
    "not an object",
    null,
  ];
  for (const b of bad) expect(parseNoteDoc(b)).toBeNull();
});

test("parseNoteDoc drops unknown attributes", () => {
  const withExtra = { type: "doc", content: [{ type: "paragraph", attrs: { onclick: "evil()" }, content: [{ type: "text", text: "hi" }] }] };
  expect(parseNoteDoc(withExtra)).toEqual({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "hi" }] }] });
});

test(`parseNoteDoc rejects notes over ${MAX_NOTE_TEXT} characters of text`, () => {
  const big = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "x".repeat(MAX_NOTE_TEXT + 1) }] }] };
  expect(parseNoteDoc(big)).toBeNull();
});

test("noteToPlainText joins blocks with newlines", () => {
  expect(noteToPlainText(doc)).toBe("Plan\nBuy below 4,000\none\ntwo\nx = 1\n\na\nb");
});

test("isEmptyNote is true for no text at all", () => {
  expect(isEmptyNote({ type: "doc", content: [{ type: "paragraph" }] })).toBe(true);
  expect(isEmptyNote({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "  " }] }] })).toBe(true);
  expect(isEmptyNote(doc)).toBe(false);
});

test("note ids are namespaced by what they belong to", () => {
  expect(noteId.instrument("NSE:TCS")).toBe("instrument:NSE:TCS");
  expect(noteId.rule("r1")).toBe("rule:r1");
});
