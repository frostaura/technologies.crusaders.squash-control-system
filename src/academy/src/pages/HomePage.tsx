import { useState } from "react";
import { Card, ProgressBar, Tick, buttonOutline, buttonPrimary } from "../components/bits";
import { Inline } from "../components/Inline";
import { content, flowsOf, PATH_META } from "../lib/content";
import { go, href } from "../lib/router";
import { doneCount, nextUp } from "../progress/model";
import { useProgress } from "../progress/store";

export function HomePage() {
  const progress = useProgress();
  const [q, setQ] = useState("");
  const resume = progress.last && content.flows[progress.last.flow] && !progress.done[progress.last.flow]
    ? { flow: content.flows[progress.last.flow], step: progress.last.step }
    : undefined;

  return (
    <div className="space-y-10">
      <section className="grid items-center gap-8 lg:grid-cols-[1.1fr_1fr]">
        <div>
          <p className="mb-3 text-sm font-semibold uppercase tracking-overline text-accent-strong">Crusaders Squash Control System</p>
          <h1 className="text-4xl text-text-primary sm:text-5xl">Learn it step by step.</h1>
          <p className="mt-4 max-w-prose text-lg text-text-secondary">
            Two learning paths, one for players and one for the people who run the club. Every lesson is one
            thing you can do in the app, from where it starts to where it truly ends, with the app's own words
            and a picture of the real screen.
          </p>
          <form role="search" className="mt-6 flex max-w-lg gap-2" onSubmit={(e) => { e.preventDefault(); go(href.search(q)); }}>
            <label htmlFor="home-search" className="sr-only">Search the academy</label>
            <input id="home-search" type="search" value={q} onChange={(e) => setQ(e.target.value)}
              placeholder="Search, e.g. cancel a booking"
              className="min-h-[44px] min-w-0 flex-1 rounded-lg border border-control bg-bg-surface px-3 text-base text-text-primary placeholder:text-text-muted" />
            <button type="submit" className={buttonOutline}>Search</button>
          </form>
        </div>
        {resume ? (
          <Card className="p-5">
            <p className="text-sm font-semibold text-text-secondary">Pick up where you left off</p>
            <p className="mt-2 font-mono text-xs text-text-muted">{resume.flow.id} · step {resume.step} of {resume.flow.steps.length}</p>
            <p className="mt-1 text-xl font-display font-heading text-text-primary">{resume.flow.title}</p>
            <p className="mt-2 text-sm text-text-secondary"><Inline text={resume.flow.whatYouLearn} /></p>
            <a className={`${buttonPrimary} mt-4`} href={href.flow(resume.flow.id, resume.step)}>Continue</a>
          </Card>
        ) : (
          <Card className="p-5">
            <p className="text-sm font-semibold text-text-secondary">How a lesson works</p>
            <ol className="mt-3 space-y-3 text-sm text-text-secondary">
              <li><strong className="text-text-primary">Read what you will learn,</strong> and anything to learn first.</li>
              <li><strong className="text-text-primary">Walk the steps</strong> with Previous and Next (or the arrow keys), beside a picture of the real screen.</li>
              <li><strong className="text-text-primary">Check it worked,</strong> see what else can happen, then mark it done.</li>
            </ol>
            <p className="mt-4 text-xs text-text-muted">Your progress is kept in this browser only.</p>
          </Card>
        )}
      </section>

      <section aria-labelledby="paths-heading">
        <h2 id="paths-heading" className="mb-4 text-2xl text-text-primary">Choose your path</h2>
        <div className="grid gap-4 md:grid-cols-2">
          {content.paths.map((p) => {
            const flows = flowsOf(p.id);
            const ids = flows.map((f) => f.id);
            const done = doneCount(progress, ids);
            const next = nextUp(progress, ids);
            const meta = PATH_META[p.id];
            return (
              <Card key={p.id} className="flex flex-col p-6">
                <p className="text-sm font-semibold text-accent-strong">{meta.who}</p>
                <h3 className="mt-1 text-2xl text-text-primary">
                  <a href={href.path(p.id)} className="hover:underline">{p.title}</a>
                </h3>
                <p className="mt-2 text-text-secondary">{meta.blurb}</p>
                <p className="mt-3 text-sm text-text-muted">
                  {flows.length} lessons in {p.sections.length} sections
                </p>
                <div className="mt-4"><ProgressBar done={done} total={flows.length} label={`${p.title} progress`} /></div>
                <div className="mt-5 flex flex-wrap gap-2">
                  {next ? (
                    <a className={buttonPrimary} href={href.flow(next)}>
                      {done === 0 ? "Start" : "Continue"} with {next}
                    </a>
                  ) : (
                    <span className="inline-flex min-h-[44px] items-center gap-2 font-semibold text-success-strong"><Tick /> Path complete</span>
                  )}
                  <a className={buttonOutline} href={href.path(p.id)}>See every lesson</a>
                </div>
              </Card>
            );
          })}
        </div>
      </section>
    </div>
  );
}
