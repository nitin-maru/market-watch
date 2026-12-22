"use client";

import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useEffect, useRef, useState } from "react";
import { parseNoteDoc, type NoteDoc } from "@/notes/note";

const SAVE_DELAY_MS = 600;

// Only the formatting the spec asks for; anything else pasted in is dropped by the editor schema.
const extensions = [
  StarterKit.configure({ heading: { levels: [1, 2, 3] }, blockquote: false, strike: false, underline: false, link: false }),
];

type Tool = { label: string; text: string; active?: (e: Editor) => boolean; run: (e: Editor) => void };

const TOOLS: Tool[] = [
  { label: "Bold", text: "B", active: (e) => e.isActive("bold"), run: (e) => e.chain().focus().toggleBold().run() },
  { label: "Italic", text: "I", active: (e) => e.isActive("italic"), run: (e) => e.chain().focus().toggleItalic().run() },
  { label: "Inline code", text: "</>", active: (e) => e.isActive("code"), run: (e) => e.chain().focus().toggleCode().run() },
  { label: "Normal text", text: "¶", active: (e) => e.isActive("paragraph"), run: (e) => e.chain().focus().setParagraph().run() },
  ...([1, 2, 3] as const).map((level) => ({
    label: `Heading ${level}`,
    text: `H${level}`,
    active: (e: Editor) => e.isActive("heading", { level }),
    run: (e: Editor) => e.chain().focus().toggleHeading({ level }).run(),
  })),
  { label: "Bullet list", text: "•", active: (e) => e.isActive("bulletList"), run: (e) => e.chain().focus().toggleBulletList().run() },
  { label: "Numbered list", text: "1.", active: (e) => e.isActive("orderedList"), run: (e) => e.chain().focus().toggleOrderedList().run() },
  { label: "Code block", text: "{ }", active: (e) => e.isActive("codeBlock"), run: (e) => e.chain().focus().toggleCodeBlock().run() },
  { label: "Divider", text: "―", run: (e) => e.chain().focus().setHorizontalRule().run() },
];

/** Rich-text note that saves itself while you type. Give it a `key` per note so switching notes remounts it. */
export function NoteEditor({ label, initial, onSave }: { label: string; initial?: NoteDoc; onSave: (doc: NoteDoc) => void }) {
  const save = useRef(onSave);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [status, setStatus] = useState<"" | "Saving…" | "Saved">("");

  useEffect(() => {
    save.current = onSave;
  }, [onSave]);

  const editor = useEditor({
    extensions,
    content: initial ?? "",
    immediatelyRender: false, // the server can't render the editor; it mounts in the browser
    editorProps: {
      attributes: {
        "aria-label": label,
        class: "note-content min-h-24 max-h-96 overflow-y-auto rounded-b-lg border border-t-0 border-line bg-surface px-3 py-2 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent",
      },
    },
    onUpdate: () => {
      setStatus("Saving…");
      clearTimeout(timer.current);
      timer.current = setTimeout(flush, SAVE_DELAY_MS);
    },
    onBlur: () => flush(),
  });

  function flush() {
    if (!editor || timer.current === undefined) return;
    clearTimeout(timer.current);
    timer.current = undefined;
    const doc = parseNoteDoc(editor.getJSON());
    if (doc) {
      save.current(doc);
      setStatus("Saved");
    }
  }

  // Save anything pending when the note closes or switches.
  useEffect(() => () => flush());

  const active = useEditorState({
    editor,
    selector: ({ editor: e }) => (e ? TOOLS.map((t) => t.active?.(e) ?? false) : TOOLS.map(() => false)),
  });

  return (
    <div>
      <div role="toolbar" aria-label={`Formatting for ${label}`} className="flex flex-wrap gap-0.5 rounded-t-lg border border-line bg-background px-1 py-1">
        {TOOLS.map((t, i) => (
          <button
            key={t.label}
            type="button"
            aria-label={t.label}
            title={t.label}
            aria-pressed={t.active ? !!active?.[i] : undefined}
            disabled={!editor}
            onClick={() => editor && t.run(editor)}
            className={`min-w-8 rounded px-1.5 py-1 font-mono text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${active?.[i] ? "bg-accent text-white" : "hover:bg-accent/10"}`}
          >
            {t.text}
          </button>
        ))}
        <span aria-live="polite" className="ml-auto self-center px-1 text-xs text-muted">{status}</span>
      </div>
      <EditorContent editor={editor} />
    </div>
  );
}
