import type { ReactNode } from "react";
import { content } from "../lib/content";
import { href } from "../lib/router";

const TOKEN = /(`[^`]+`)|(\*\*[^*]+\*\*)|(\*[^*\s][^*]*\*)|(\[[^\]]+\]\([^)\s]+\))|\b((?:PLY|ADM)-\d{2})\b/g;

/**
 * The markdown the flows use inside a line — **bold** (on-screen words), *italic*, `code`,
 * [links](…) — and a bare flow id ("PLY-03") turned into a link to that flow. Rendered as
 * elements, never as HTML, so nothing in a source file can inject markup.
 */
export function Inline({ text, links = true }: { text: string; links?: boolean }) {
  return <>{render(text, links)}</>;
}

export function render(text: string, links = true): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let i = 0;
  for (const m of text.matchAll(TOKEN)) {
    const at = m.index ?? 0;
    if (at > last) out.push(text.slice(last, at));
    const key = `t${i++}`;
    const [whole, code, bold, italic, link, flowId] = m;
    if (code) {
      out.push(<code key={key} className="rounded-sm bg-bg-muted px-1 py-0.5 font-mono text-[0.9em] text-text-primary [overflow-wrap:anywhere]">{code.slice(1, -1)}</code>);
    } else if (bold) {
      out.push(<strong key={key} className="font-semibold text-text-primary">{render(bold.slice(2, -2), links)}</strong>);
    } else if (italic) {
      out.push(<em key={key}>{render(italic.slice(1, -1), links)}</em>);
    } else if (!links && (link || flowId)) {
      out.push(link ? /^\[([^\]]+)\]/.exec(link)![1] : <span key={key} className="font-mono text-[0.9em]">{flowId}</span>);
    } else if (link) {
      const lm = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(link)!;
      const url = lm[2];
      const external = /^https?:\/\//.test(url);
      out.push(
        <a key={key} href={external ? url : undefined} className="font-medium text-accent-strong underline underline-offset-2"
          {...(external ? { target: "_blank", rel: "noreferrer" } : {})}>{lm[1]}</a>,
      );
    } else if (flowId) {
      const f = content.flows[flowId];
      out.push(
        f ? (
          <a key={key} href={href.flow(flowId)} title={f.title}
            className="font-mono text-[0.9em] font-medium text-accent-strong underline decoration-dotted underline-offset-2">{flowId}</a>
        ) : <span key={key} className="font-mono text-[0.9em]">{flowId}</span>,
      );
    } else {
      out.push(whole);
    }
    last = at + whole.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}
