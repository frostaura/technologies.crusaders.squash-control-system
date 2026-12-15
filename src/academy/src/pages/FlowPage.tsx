import { useEffect, useRef } from "react";
import { Card, FlowId, LevelChip, Tick, buttonOutline, buttonPrimary } from "../components/bits";
import { Inline } from "../components/Inline";
import { ShotFrame } from "../components/ShotFrame";
import { addressIn } from "../lib/address";
import type { Flow } from "../content/types";
import { content, learningPath, nextInPath, previousInPath, PATH_META } from "../lib/content";
import { go, href } from "../lib/router";
import { markSeen, setDone } from "../progress/model";
import { updateProgress, useProgress } from "../progress/store";

const REPO = "https://github.com/frostaura/technologies.crusaders.squash-control-system/blob/main";

/**
 * One lesson. The step is the address (`#/flow/<ID>/step/<n>`): the highlighted step, "Step n of
 * m" and the pager all follow it, so Back and Forward walk the steps and a link can land on one.
 */
export function FlowPage({ flow, step: asked }: { flow: Flow; step: number }) {
  const progress = useProgress();
  const total = flow.steps.length;
  const step = Math.min(Math.max(1, asked), total);
  const done = Boolean(progress.done[flow.id]);
  const next = nextInPath(flow);
  const previous = previousInPath(flow);
  const path = learningPath(flow.path);
  const shot = flow.screen ? content.shots[flow.screen] : undefined;
  const pictured = Boolean(shot?.src);
  const stepRefs = useRef<(HTMLLIElement | null)[]>([]);
  const firstRender = useRef(true);
  const finishRef = useRef<HTMLDivElement>(null);

  // An out-of-range step in the address is corrected in place, not pushed.
  useEffect(() => {
    if (asked !== step) go(href.flow(flow.id, step), true);
  }, [asked, step, flow.id]);

  useEffect(() => {
    updateProgress((p) => markSeen(p, flow.id, step));
    if (firstRender.current) {
      firstRender.current = false;
      if (step === 1) return;
    }
    stepRefs.current[step - 1]?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [flow.id, step]);

  const goStep = (n: number) => go(href.flow(flow.id, n));
  const finish = () => {
    updateProgress((p) => setDone(p, flow.id, true));
    finishRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
    finishRef.current?.focus({ preventScroll: true });
  };

  // ← and → walk the steps, unless the reader is typing or using a control that owns the keys.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (e.key === "ArrowRight" && step < total) { e.preventDefault(); goStep(step + 1); }
      if (e.key === "ArrowLeft" && step > 1) { e.preventDefault(); goStep(step - 1); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const current = flow.steps[step - 1];

  return (
    <article aria-labelledby="flow-title">
      <nav aria-label="Where this lesson sits" className="mb-3 flex flex-wrap items-center gap-x-2 text-sm text-text-secondary">
        <a href={href.path(flow.path)} className="underline underline-offset-2">{path.title}</a>
        <span aria-hidden="true">›</span>
        <span>{flow.section}</span>
      </nav>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <FlowId id={flow.id} />
        <LevelChip level={flow.level} />
        {done && <span className="inline-flex items-center gap-1 text-sm font-semibold text-success-strong"><Tick className="h-4 w-4" /> Done</span>}
      </div>
      <h1 id="flow-title" className="text-3xl text-text-primary sm:text-4xl">{flow.title}</h1>
      <p className="mt-3 max-w-prose text-lg text-text-secondary"><Inline text={flow.whatYouLearn} /></p>

      <dl className="mt-5 grid max-w-4xl gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
        <Fact term="Who">{flow.who}</Fact>
        <Fact term="Starts at">{flow.startsAt}</Fact>
        {flow.needs && !/^nothing\.?$/i.test(flow.needs) && <Fact term="Needs">{flow.needs}</Fact>}
        {flow.learnFirst.length > 0 && (
          <div>
            <dt className="font-semibold text-text-primary">Learn first</dt>
            <dd className="mt-1 flex flex-wrap gap-2">
              {flow.learnFirst.map((id) => (
                <a key={id} href={href.flow(id)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-border bg-bg-surface px-3 text-sm hover:bg-bg-muted sm:min-h-[36px]">
                  {progress.done[id] && <Tick className="h-4 w-4" />}
                  <span className="font-mono text-xs text-text-muted">{id}</span>
                  <span className="text-text-primary">{content.flows[id].title}</span>
                </a>
              ))}
            </dd>
          </div>
        )}
      </dl>

      <div className={`mt-8 grid gap-8 ${pictured ? (shot!.device === "phone" ? "lg:grid-cols-[20rem_minmax(0,1fr)]" : "xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]") : ""}`}>
        {pictured && (
          <div className="lg:sticky lg:top-24 lg:self-start">
            <ShotFrame shot={shot!} address={addressIn(flow.startsAt)} />
          </div>
        )}

        <section aria-labelledby="steps-heading" className="min-w-0">
          <h2 id="steps-heading" className="text-xl text-text-primary">Steps</h2>
          <ol className="mt-3 space-y-2">
            {flow.steps.map((s, i) => {
              const n = i + 1;
              const on = n === step;
              return (
                <li key={n} ref={(el) => { stepRefs.current[i] = el; }} aria-current={on ? "step" : undefined}
                  className={`scroll-mt-28 rounded-xl border transition-colors ${on ? "border-primary bg-accent-soft shadow-sm" : "border-border bg-bg-surface"}`}>
                  <button type="button" onClick={() => goStep(n)}
                    className="flex w-full gap-3 rounded-xl p-3 text-left sm:p-4" aria-label={`Step ${n}`}
                    aria-describedby={`step-text-${n}`}>
                    <span aria-hidden="true"
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-mono text-sm font-semibold ${on ? "bg-primary text-primary-ink" : "bg-bg-muted text-text-secondary"}`}>
                      {n}
                    </span>
                    <span id={`step-text-${n}`} className="min-w-0 flex-1 text-text-secondary [overflow-wrap:anywhere]">
                      <Inline text={s.text} links={false} />
                      {s.items.length > 0 && (
                        <ul className="mt-2 list-disc space-y-1 pl-5">
                          {s.items.map((it, j) => <li key={j}><Inline text={it} links={false} /></li>)}
                        </ul>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>

          <div className="sticky bottom-0 z-20 -mx-4 mt-4 border-t border-border bg-bg-app/95 px-4 py-3 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:px-0 sm:backdrop-blur-none">
            <div className="flex items-center gap-2" role="group" aria-label="Step controls">
              <button type="button" className={buttonOutline} disabled={step <= 1} onClick={() => goStep(step - 1)}>
                <span aria-hidden="true">←</span> Previous
              </button>
              <p className="flex-1 text-center text-sm text-text-secondary" aria-live="polite">
                Step <strong className="text-text-primary">{step}</strong> of {total}
              </p>
              {step < total ? (
                <button type="button" className={buttonPrimary} onClick={() => goStep(step + 1)}>
                  Next <span aria-hidden="true">→</span>
                </button>
              ) : (
                <button type="button" className={buttonPrimary} onClick={finish}>{done ? "Finished" : "Finish"}</button>
              )}
            </div>
            <p className="sr-only" aria-live="polite">{current ? `Step ${step}: ${current.text.replace(/[*`]/g, "")}` : ""}</p>
          </div>

          <div ref={finishRef} tabIndex={-1} className="mt-8 scroll-mt-28 outline-none">
            <Card className={`p-5 ${done ? "border-success-strong" : ""}`}>
              <h2 className="text-lg text-text-primary">You know it worked when</h2>
              <p className="mt-2 text-text-secondary"><Inline text={flow.workedWhen} /></p>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button type="button" aria-pressed={done}
                  className={done ? `${buttonOutline} text-success-strong` : buttonOutline}
                  onClick={() => updateProgress((p) => setDone(p, flow.id, !done))}>
                  {done ? <><Tick className="h-4 w-4" /> Done</> : "Mark as done"}
                </button>
                {done && next && <a className={buttonPrimary} href={href.flow(next.id)}>Next lesson: {next.id} <span aria-hidden="true">→</span></a>}
                {done && !next && <a className={buttonPrimary} href={href.path(flow.path)}>Back to {PATH_META[flow.path].label}</a>}
              </div>
            </Card>
          </div>

          {flow.variations.length > 0 && (
            <section aria-labelledby="else-heading" className="mt-8">
              <h2 id="else-heading" className="text-lg text-text-primary">What else can happen</h2>
              <ul className="mt-3 space-y-2">
                {flow.variations.map((v, i) => (
                  <li key={i} className="rounded-lg border border-border bg-bg-surface px-4 py-3 text-sm text-text-secondary [overflow-wrap:anywhere]">
                    <Inline text={v} />
                  </li>
                ))}
              </ul>
            </section>
          )}

          <details className="mt-8 rounded-lg border border-border bg-bg-surface px-4 py-3 text-sm">
            <summary className="cursor-pointer font-semibold text-text-primary">Behind the screen</summary>
            <div className="mt-3 space-y-2 text-text-secondary [overflow-wrap:anywhere]">
              {flow.where && <p><span className="font-semibold text-text-primary">Where: </span><Inline text={flow.where} /></p>}
              <p>
                Written in <a className="underline underline-offset-2" href={`${REPO}/${flow.source.file}#L${flow.source.line}`} target="_blank" rel="noreferrer">
                  {flow.source.file}</a>, line {flow.source.line}.
              </p>
            </div>
          </details>
        </section>
      </div>

      <nav aria-label="Other lessons" className="mt-12 grid gap-3 border-t border-border pt-6 sm:grid-cols-2">
        {previous ? (
          <a href={href.flow(previous.id)} className="rounded-lg border border-border bg-bg-surface p-4 hover:bg-bg-muted">
            <span className="text-xs text-text-muted">← Previous lesson</span>
            <span className="mt-1 block font-semibold text-text-primary"><span className="font-mono text-xs text-text-muted">{previous.id}</span> {previous.title}</span>
          </a>
        ) : <span />}
        {next && (
          <a href={href.flow(next.id)} className="rounded-lg border border-border bg-bg-surface p-4 text-right hover:bg-bg-muted">
            <span className="text-xs text-text-muted">Next lesson →</span>
            <span className="mt-1 block font-semibold text-text-primary"><span className="font-mono text-xs text-text-muted">{next.id}</span> {next.title}</span>
          </a>
        )}
      </nav>
    </article>
  );
}

function Fact({ term, children }: { term: string; children: string }) {
  return (
    <div>
      <dt className="font-semibold text-text-primary">{term}</dt>
      <dd className="mt-1 text-text-secondary [overflow-wrap:anywhere]"><Inline text={children} /></dd>
    </div>
  );
}
