import type { ReactNode } from "react";
import type { NoteDoc, NoteNode } from "@/notes/note";

/**
 * Read-only rendering of a validated note, built as React elements (never HTML
 * strings), so shared or imported notes cannot inject markup.
 */
function render(n: NoteNode, key: number): ReactNode {
  const kids = "content" in n && n.content ? n.content.map(render) : null;
  switch (n.type) {
    case "text": {
      let out: ReactNode = n.text;
      for (const m of n.marks ?? []) {
        if (m.type === "bold") out = <strong>{out}</strong>;
        else if (m.type === "italic") out = <em>{out}</em>;
        else if (m.type === "code") out = <code>{out}</code>;
      }
      return <span key={key}>{out}</span>;
    }
    case "hardBreak":
      return <br key={key} />;
    case "paragraph":
      return <p key={key}>{kids}</p>;
    case "heading": {
      // Note headings sit inside page sections, so they render one level down the page outline.
      const H = (["h3", "h4", "h5"] as const)[n.attrs.level - 1];
      return <H key={key}>{kids}</H>;
    }
    case "codeBlock":
      return <pre key={key}><code>{kids}</code></pre>;
    case "horizontalRule":
      return <hr key={key} />;
    case "bulletList":
      return <ul key={key}>{kids}</ul>;
    case "orderedList":
      return <ol key={key} start={n.attrs?.start}>{kids}</ol>;
    case "listItem":
      return <li key={key}>{kids}</li>;
  }
}

export function NoteView({ doc }: { doc: NoteDoc }) {
  return <div className="note-content text-sm">{doc.content?.map(render)}</div>;
}
