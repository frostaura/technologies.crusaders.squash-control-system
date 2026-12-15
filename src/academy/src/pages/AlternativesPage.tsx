import { useState } from "react";
import { Card, PageTitle, buttonPrimary } from "../components/bits";
import { CAPABILITIES, CONCEPTS, type Concept } from "../alternatives/catalog";
import { Clubhouse } from "../alternatives/concepts/Clubhouse";
import { AskTheClub } from "../alternatives/concepts/AskTheClub";
import { OneThing } from "../alternatives/concepts/OneThing";
import { bookingEnd, myGames, type Role } from "../alternatives/club";
import { useClub } from "../alternatives/useClub";
import { href } from "../lib/router";

/**
 * Alternative interfaces: proposals, not the product. Each is a working prototype over one pretend
 * club, next to the case for it and an honest account of how it does every capability the product
 * has today. Nothing here changes the app; this is where a new interface is chosen before it is built.
 */

const SKETCH: Record<string, string> = {
  ask: "💬",
  now: "🃏",
  clubhouse: "🏛️",
};

export function AlternativesPage() {
  return (
    <div className="space-y-10">
      <PageTitle
        eyebrow={<span className="font-semibold uppercase tracking-overline text-accent-strong">Proposals · not the product</span>}
        title="Alternative interfaces"
        lede="Three completely different ways the same club could be run from a phone — each one a working prototype you can try as a player or as an administrator. Nothing here changes the app; this is where we choose."
      />
      <div className="grid gap-4 md:grid-cols-3">
        {CONCEPTS.map((c) => (
          <Card key={c.id} className="flex flex-col p-6">
            <span aria-hidden="true" className="text-4xl">{SKETCH[c.id]}</span>
            <h2 className="mt-3 text-2xl text-text-primary"><a href={href.alternative(c.id)} className="hover:underline">{c.name}</a></h2>
            <p className="mt-1 font-semibold text-text-primary">{c.tagline}</p>
            <p className="mt-2 flex-1 text-text-secondary">{c.summary}</p>
            <a className={`${buttonPrimary} mt-5 self-start`} href={href.alternative(c.id)}>Try {c.name}</a>
          </Card>
        ))}
      </div>
      <section aria-labelledby="compare-heading">
        <h2 id="compare-heading" className="mb-2 text-2xl text-text-primary">Same capabilities, three ways</h2>
        <p className="mb-4 max-w-prose text-text-secondary">
          Every capability the product has, with the lessons that teach it today. <strong className="text-text-primary">Try it</strong> means
          you can do it in that prototype; <strong className="text-text-primary">Described</strong> means the design says how, but the prototype does not build it.
        </p>
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full min-w-[720px] border-collapse text-sm">
            <thead className="bg-bg-muted text-left text-text-secondary">
              <tr>
                <th scope="col" className="p-3">Capability</th>
                {CONCEPTS.map((c) => <th key={c.id} scope="col" className="p-3">{c.name}</th>)}
              </tr>
            </thead>
            <tbody>
              {CAPABILITIES.map((cap, n) => (
                <tr key={cap.id} className={n % 2 ? "bg-bg-surface" : "bg-bg-app"}>
                  <th scope="row" className="p-3 text-left align-top font-semibold text-text-primary">
                    {cap.name}
                    <span className="mt-1 block text-xs font-normal text-text-muted">{cap.who} · {cap.flows.map((f, i) => <span key={f}>{i ? ", " : ""}<a className="font-mono hover:underline" href={href.flow(f)}>{f}</a></span>)}</span>
                  </th>
                  {CONCEPTS.map((c) => (
                    <td key={c.id} className="p-3 align-top text-text-secondary">
                      <LiveTag live={c.how[cap.id].live} /> {c.how[cap.id].text}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function LiveTag({ live }: { live: boolean }) {
  return live
    ? <span className="mr-1 inline-flex rounded-full bg-success-soft px-2 py-0.5 text-xs font-semibold text-success-strong">Try it</span>
    : <span className="mr-1 inline-flex rounded-full bg-bg-muted px-2 py-0.5 text-xs font-semibold text-text-secondary">Described</span>;
}

export function AlternativePage({ concept }: { concept: Concept }) {
  const api = useClub();
  const [role, setRole] = useState<Role>("player");
  const [round, setRound] = useState(0);
  const next = myGames(api.club, api.club.meId).find((b) => b.status === "booked");
  const reset = () => { api.reset(); setRound((r) => r + 1); };
  const view = concept.id === "ask" ? AskTheClub : concept.id === "now" ? OneThing : Clubhouse;
  const View = view;
  const others = CONCEPTS.filter((c) => c.id !== concept.id);

  return (
    <div className="space-y-10">
      <PageTitle
        eyebrow={<a href={href.alternatives()} className="hover:underline">Alternative interfaces</a>}
        title={concept.name}
        lede={concept.tagline}
      />
      <section aria-labelledby="try-heading" className={concept.id === "clubhouse" ? "space-y-4" : "grid items-start gap-8 lg:grid-cols-[400px_minmax(0,1fr)]"}>
        <div className="space-y-3">
          <h2 id="try-heading" className="sr-only">Try it</h2>
          <div className="flex flex-wrap items-center gap-2">
            <div role="radiogroup" aria-label="Try it as" className="inline-flex rounded-lg border border-control p-1">
              {(["player", "admin"] as const).map((r) => (
                <button key={r} type="button" role="radio" aria-checked={role === r} onClick={() => setRole(r)}
                  className={`min-h-[40px] rounded-md px-3 text-sm font-semibold ${role === r ? "bg-primary text-primary-ink" : "text-text-primary hover:bg-bg-muted"}`}>
                  {r === "player" ? "Player" : "Administrator"}
                </button>
              ))}
            </div>
            <button type="button" className="min-h-[40px] rounded-lg border border-control px-3 text-sm font-semibold text-text-primary hover:bg-bg-muted" disabled={!next}
              onClick={() => next && api.run({ type: "time", to: Math.min(next.start + 60_000, bookingEnd(next) - 60_000) })}>
              Skip to my next game
            </button>
            <button type="button" className="min-h-[40px] rounded-lg px-3 text-sm font-semibold text-text-secondary hover:bg-bg-muted" onClick={reset}>Start over</button>
          </div>
          <View key={`${role}-${round}`} api={api} role={role} />
          <p className="text-xs text-text-muted">A pretend club, drawn around today. Nothing is sent anywhere; “Start over” puts it back.</p>
        </div>
        <div className="space-y-8">
          <Block title="The idea">{concept.idea.map((p) => <p key={p}>{p}</p>)}</Block>
          <Block title="Why it's simpler"><ul className="list-disc space-y-1 pl-5">{concept.simpler.map((p) => <li key={p}>{p}</li>)}</ul></Block>
          <Block title="What it would need that doesn't exist yet">
            <ul className="space-y-2">{concept.needs.map((n) => <li key={n.name}><strong className="text-text-primary">{n.name}.</strong> {n.why}</li>)}</ul>
          </Block>
          <Block title="What it costs"><ul className="list-disc space-y-1 pl-5">{concept.tradeoffs.map((p) => <li key={p}>{p}</li>)}</ul></Block>
        </div>
      </section>
      <section aria-labelledby="every-heading">
        <h2 id="every-heading" className="mb-3 text-2xl text-text-primary">How it does everything the product does</h2>
        <div className="grid gap-3 md:grid-cols-2">
          {CAPABILITIES.map((cap) => (
            <Card key={cap.id} className="p-4">
              <p className="flex flex-wrap items-center gap-2 font-semibold text-text-primary"><LiveTag live={concept.how[cap.id].live} />{cap.name}</p>
              <p className="mt-1 text-sm text-text-secondary">{concept.how[cap.id].text}</p>
              <p className="mt-2 text-xs text-text-muted">{cap.who} · today: {cap.flows.map((f, i) => <span key={f}>{i ? ", " : ""}<a className="font-mono hover:underline" href={href.flow(f)}>{f}</a></span>)}</p>
            </Card>
          ))}
        </div>
      </section>
      <nav aria-label="Other alternatives" className="flex flex-wrap gap-3">
        {others.map((c) => <a key={c.id} className={buttonPrimary} href={href.alternative(c.id)}>Next: {c.name}</a>)}
      </nav>
    </div>
  );
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 text-xl text-text-primary">{title}</h2>
      <div className="space-y-2 text-text-secondary">{children}</div>
    </section>
  );
}
