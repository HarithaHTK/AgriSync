import { Fragment, type ReactNode } from "react";

/** Inline markdown: **bold**, *italic* and `code`. Everything else stays plain text (never HTML). */
function inline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\s][^*]*\*)/g;
  let last = 0;
  for (const m of text.matchAll(re)) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const t = m[0];
    if (t.startsWith("**")) out.push(<strong key={m.index}>{t.slice(2, -2)}</strong>);
    else if (t.startsWith("`")) out.push(<code key={m.index}>{t.slice(1, -1)}</code>);
    else out.push(<em key={m.index}>{t.slice(1, -1)}</em>);
    last = m.index + t.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const BULLET = /^\s*[-*•]\s+/;
const NUMBERED = /^\s*\d+[.)]\s+/;
const HEADING = /^\s*#{1,6}\s+/;

/**
 * The light markdown the assistant writes: paragraphs, bullet and numbered lists, headings (shown bold), and inline
 * bold / italic / code. Rendered as React elements, so model output can never inject HTML.
 */
export function MarkdownLite({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  let para: string[] = [];

  const flushPara = () => {
    if (para.length) blocks.push(<p key={blocks.length}>{para.map((l, i) => <Fragment key={i}>{i > 0 && <br />}{inline(l)}</Fragment>)}</p>);
    para = [];
  };
  const flushList = () => {
    if (!list) return;
    const items = list.items.map((it, i) => <li key={i}>{inline(it)}</li>);
    blocks.push(list.ordered ? <ol key={blocks.length}>{items}</ol> : <ul key={blocks.length}>{items}</ul>);
    list = null;
  };

  for (const line of text.split("\n")) {
    const bullet = BULLET.test(line);
    const numbered = !bullet && NUMBERED.test(line);
    if (bullet || numbered) {
      flushPara();
      if (!list || list.ordered !== numbered) {
        flushList();
        list = { ordered: numbered, items: [] };
      }
      list.items.push(line.replace(bullet ? BULLET : NUMBERED, ""));
    } else if (!line.trim()) {
      flushPara();
      flushList();
    } else if (HEADING.test(line)) {
      flushPara();
      flushList();
      blocks.push(<p key={blocks.length}><strong>{inline(line.replace(HEADING, ""))}</strong></p>);
    } else {
      flushList();
      para.push(line);
    }
  }
  flushPara();
  flushList();
  return <div className="assistant-md">{blocks}</div>;
}
