import { useEffect, useMemo, useRef, useState } from "react";
import { FlowId, LevelChip, PageTitle } from "../components/bits";
import { Inline } from "../components/Inline";
import { search } from "../content/search";
import { content, PATH_META } from "../lib/content";
import { go, href } from "../lib/router";

export function SearchPage({ q }: { q: string }) {
  const [text, setText] = useState(q);
  const input = useRef<HTMLInputElement>(null);
  const flows = useMemo(() => content.order.map((id) => content.flows[id]), []);
  const hits = useMemo(() => search(flows, q), [flows, q]);

  useEffect(() => { input.current?.focus(); }, []);
  // Typing keeps the address current without filling the history with every letter.
  useEffect(() => {
    const t = setTimeout(() => { if (text !== q) go(href.search(text), true); }, 150);
    return () => clearTimeout(t);
  }, [text, q]);

  return (
    <div className="max-w-3xl">
      <PageTitle title="Search" lede="Every lesson in both paths: titles, steps, the app's own words and what else can happen." />
      <form role="search" onSubmit={(e) => { e.preventDefault(); go(href.search(text), true); }}>
        <label htmlFor="q" className="mb-1 block text-sm font-semibold text-text-primary">Search the academy</label>
        <input ref={input} id="q" type="search" value={text} onChange={(e) => setText(e.target.value)}
          placeholder="e.g. partner, refund, lights, PayFast"
          className="min-h-[48px] w-full rounded-lg border border-control bg-bg-surface px-3 text-base text-text-primary placeholder:text-text-muted" />
      </form>
      <p className="mt-4 text-sm text-text-muted" aria-live="polite">
        {q.trim() === "" ? `${content.order.length} lessons to search.` : hits.length === 0 ? `Nothing matches "${q}". Try fewer words.` : `${hits.length} ${hits.length === 1 ? "lesson matches" : "lessons match"}.`}
      </p>
      <ul className="mt-4 space-y-3">
        {hits.map(({ flow, snippet }) => (
          <li key={flow.id}>
            <a href={href.flow(flow.id)} className="block rounded-xl border border-border bg-bg-surface p-4 hover:bg-bg-muted">
              <span className="flex flex-wrap items-center gap-2">
                <FlowId id={flow.id} />
                <LevelChip level={flow.level} />
                <span className="text-xs text-text-muted">{PATH_META[flow.path].label} · {flow.section}</span>
              </span>
              <span className="mt-1 block font-semibold text-text-primary">{flow.title}</span>
              <span className="mt-1 block text-sm text-text-secondary [overflow-wrap:anywhere]"><Inline text={snippet} links={false} /></span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
