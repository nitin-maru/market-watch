import { z } from "zod";

/**
 * Notes are TipTap JSON documents. This allow-list is the only formatting the
 * app accepts (spec 5.5): bold, italic, inline code, headings 1–3, paragraphs,
 * code blocks, bullet/ordered lists, horizontal rules and line breaks. Anything
 * else (unknown nodes, links, HTML) is rejected, and unknown attributes are
 * dropped, so imported or shared notes can never carry script or markup.
 */

export const MAX_NOTE_TEXT = 20_000;

const mark = z.object({ type: z.enum(["bold", "italic", "code"]) });
const text = z.object({ type: z.literal("text"), text: z.string().min(1), marks: z.array(mark).optional() });
const hardBreak = z.object({ type: z.literal("hardBreak") });
const inline = z.union([text, hardBreak]);

export type NoteNode =
  | z.infer<typeof text>
  | z.infer<typeof hardBreak>
  | { type: "paragraph"; content?: NoteNode[] }
  | { type: "heading"; attrs: { level: 1 | 2 | 3 }; content?: NoteNode[] }
  | { type: "codeBlock"; attrs?: { language?: string | null }; content?: NoteNode[] }
  | { type: "horizontalRule" }
  | { type: "bulletList"; content?: NoteNode[] }
  | { type: "orderedList"; attrs?: { start?: number }; content?: NoteNode[] }
  | { type: "listItem"; content?: NoteNode[] };

export type NoteDoc = { type: "doc"; content?: NoteNode[] };

const paragraph = z.object({ type: z.literal("paragraph"), content: z.array(inline).optional() });
const heading = z.object({
  type: z.literal("heading"),
  attrs: z.object({ level: z.union([z.literal(1), z.literal(2), z.literal(3)]) }),
  content: z.array(inline).optional(),
});
const codeBlock = z.object({
  type: z.literal("codeBlock"),
  attrs: z.object({ language: z.string().max(30).nullable().optional() }).optional(),
  content: z.array(text.omit({ marks: true })).optional(),
});
const horizontalRule = z.object({ type: z.literal("horizontalRule") });

const block: z.ZodType<NoteNode> = z.lazy(() => z.union([paragraph, heading, codeBlock, horizontalRule, bulletList, orderedList]));
const listItem = z.object({ type: z.literal("listItem"), content: z.array(block).optional() });
const bulletList = z.object({ type: z.literal("bulletList"), content: z.array(listItem).optional() });
const orderedList = z.object({
  type: z.literal("orderedList"),
  attrs: z.object({ start: z.number().int().min(0).optional() }).optional(),
  content: z.array(listItem).optional(),
});

export const noteDocSchema = z
  .object({ type: z.literal("doc"), content: z.array(block).optional() })
  .refine((d) => noteToPlainText(d as NoteDoc).length <= MAX_NOTE_TEXT, { message: `Notes are limited to ${MAX_NOTE_TEXT} characters.` });

/** Validate and clean an untrusted note document; null if it is not allowed. */
export function parseNoteDoc(value: unknown): NoteDoc | null {
  const r = noteDocSchema.safeParse(value);
  return r.success ? (r.data as NoteDoc) : null;
}

const INLINE_CONTAINERS = new Set(["paragraph", "heading", "codeBlock"]);

function textOf(node: { type: string; text?: string; content?: unknown[] }): string {
  if (node.type === "text") return node.text ?? "";
  if (node.type === "hardBreak") return "\n";
  const children = (node.content ?? []) as (typeof node)[];
  return children.map(textOf).join(INLINE_CONTAINERS.has(node.type) ? "" : "\n");
}

export function noteToPlainText(doc: NoteDoc): string {
  return textOf(doc);
}

export function isEmptyNote(doc: NoteDoc): boolean {
  return noteToPlainText(doc).trim() === "";
}

/** Notes are stored by what they belong to: an instrument or one alert rule. */
export const noteId = {
  instrument: (instrumentId: string) => `instrument:${instrumentId}`,
  rule: (ruleId: string) => `rule:${ruleId}`,
};

export type Note = { id: string; doc: NoteDoc; updatedAt: string };
