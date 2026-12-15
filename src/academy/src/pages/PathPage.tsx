import { Card, FlowId, LevelChip, PageTitle, ProgressBar, Ring, Tick, buttonPrimary } from "../components/bits";
import { Inline } from "../components/Inline";
import type { LearningPath } from "../content/types";
import { content, PATH_META } from "../lib/content";
import { href } from "../lib/router";
import { doneCount, nextUp } from "../progress/model";
import { useProgress } from "../progress/store";

export function PathPage({ path }: { path: LearningPath }) {
  const progress = useProgress();
  const ids = path.sections.flatMap((s) => s.flowIds);
  const done = doneCount(progress, ids);
  const next = nextUp(progress, ids);

  return (
    <div>
      <PageTitle
        eyebrow={<a href={href.home()} className="underline underline-offset-2">Academy</a>}
        title={path.title}
        lede={<Inline text={path.intro || PATH_META[path.id].blurb} />}
      />
      <div className="mb-8 grid max-w-3xl gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
        <ProgressBar done={done} total={ids.length} label="Your progress on this path" />
        {next && <a className={buttonPrimary} href={href.flow(next)}>{done === 0 ? "Start" : "Next up"}: {next}</a>}
      </div>

      <ol className="space-y-8">
        {path.sections.map((s, si) => (
          <li key={s.title}>
            <section aria-labelledby={`sec-${si}`}>
              <h2 id={`sec-${si}`} className="text-xl text-text-primary">
                <span className="mr-2 font-mono text-sm text-text-muted">{si + 1}</span>{s.title}
              </h2>
              {s.lede && <p className="mt-1 max-w-prose text-text-secondary"><Inline text={s.lede} /></p>}
              <Card className="mt-3 divide-y divide-border">
                <ol>
                  {s.flowIds.map((id) => {
                    const f = content.flows[id];
                    const isDone = Boolean(progress.done[id]);
                    const seen = progress.seen[id]?.length ?? 0;
                    return (
                      <li key={id} className="border-b border-border last:border-b-0">
                        <a href={href.flow(id)} className="flex gap-3 px-4 py-3 hover:bg-bg-muted">
                          <span className="mt-0.5">{isDone ? <Tick /> : <Ring />}</span>
                          <span className="min-w-0 flex-1">
                            <span className="flex flex-wrap items-center gap-2">
                              <FlowId id={id} />
                              <LevelChip level={f.level} />
                              {!isDone && seen > 0 && <span className="text-xs text-text-muted">step {Math.max(...progress.seen[id])} of {f.steps.length} seen</span>}
                              <span className="sr-only">{isDone ? "Done." : "Not done."}</span>
                            </span>
                            <span className="mt-0.5 block font-semibold text-text-primary">{f.title}</span>
                            <span className="mt-0.5 block text-sm text-text-secondary"><Inline text={f.whatYouLearn} links={false} /></span>
                          </span>
                        </a>
                      </li>
                    );
                  })}
                </ol>
              </Card>
            </section>
          </li>
        ))}
      </ol>
    </div>
  );
}
