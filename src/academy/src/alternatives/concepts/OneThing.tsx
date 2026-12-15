import { useState, type ReactNode } from "react";
import {
  SETTING_WORDS, balance, bookingEnd, courtName, daySlots, firstName, freeSlots, invitesFor, isFree, member, myGames, priceFor, rand, startOfDay, when,
  type Action, type Club, type Role, type Settings,
} from "../club";
import type { ClubApi } from "../useClub";
import { dayWord, hhmm } from "../format";
import { Avatar, PhoneFrame, Pill } from "../ui";

/**
 * Concept 2 — One thing at a time. The app ranks what needs this person right now and shows only
 * the top card, in large type, with one obvious button. "Not now" puts a card aside; an empty
 * stack is the success state. Starting something yourself is "I want to…", one question a screen.
 */

interface Item { key: string; tone: "urgent" | "act" | "info" | "nudge"; eyebrow: string; title: string; body?: ReactNode; actions: { label: string; a?: Action; go?: Wizard; quiet?: boolean }[] }

type Wizard = "menu" | "play" | "topup" | "minutes" | "door" | "result" | "details" | "member" | "sell" | "everything";

const big = "flex min-h-[56px] w-full items-center justify-center rounded-2xl px-5 text-lg font-semibold";
const bigPrimary = `${big} bg-primary text-primary-ink hover:bg-primary-hover disabled:opacity-50`;
const bigQuiet = `${big} border-2 border-control bg-bg-surface text-text-primary hover:bg-bg-muted`;

function usualSlot(club: Club): { courtId: number; start: number } | undefined {
  // "Your usual": the weekday and time you book most, on its next free court. One past game is enough in a prototype.
  const past = myGames(club, club.meId, true);
  const ref = past[0];
  if (!ref) return undefined;
  const at = new Date(ref.start);
  for (let d = 1; d <= 7; d++) {
    const day = startOfDay(club.now) + d * 86_400_000;
    if (new Date(day).getDay() !== at.getDay()) continue;
    const t = new Date(day);
    t.setHours(at.getHours(), at.getMinutes(), 0, 0);
    const c = club.courts.find((x) => !x.hidden && isFree(club, x.id, t.getTime(), 1));
    if (c) return { courtId: c.id, start: t.getTime() };
  }
  return undefined;
}

function stack(club: Club, role: Role): Item[] {
  const out: Item[] = [];
  const me = club.meId;
  if (role === "admin") {
    for (const f of club.faults.filter((x) => !x.resolved)) {
      out.push({ key: `fault-${f.id}`, tone: "urgent", eyebrow: "A board needs a look", title: f.text, body: <>Since {hhmm(f.at)}. Lights on {courtName(club, f.courtId)} can't be switched from here, and the box is running on its own memory of who's booked.</>, actions: [{ label: "Mark resolved", a: { type: "resolve-fault", faultId: f.id } }] });
    }
    for (const m of club.members.filter((x) => x.status === "pending")) {
      out.push({
        key: `app-${m.id}`, tone: "act", eyebrow: "Wants to join", title: m.name,
        body: <span className="flex items-center gap-3"><Avatar name={m.name} size="lg" /><span>Membership number <strong>{m.membershipNo}</strong>. Applied {m.appliedAt ? when(m.appliedAt, club.now) : ""}. Their email is confirmed.</span></span>,
        actions: [{ label: "Approve", a: { type: "approve", memberId: m.id } }, { label: "Turn down", a: { type: "reject", memberId: m.id, reason: "Membership number not found" }, quiet: true }],
      });
    }
    for (const r of club.results.filter((x) => x.status === "disputed")) {
      out.push({ key: `disp-${r.id}`, tone: "act", eyebrow: "Disputed result", title: `${firstName(club, r.playerA)} v ${firstName(club, r.playerB)}`, body: <>{firstName(club, r.enteredBy)} says {r.games[0]}–{r.games[1]}. {firstName(club, r.playerB)} disagrees.</>, actions: [{ label: `Stands at ${r.games[0]}–${r.games[1]}`, a: { type: "decide-result", resultId: r.id, games: r.games } }, { label: `Make it ${r.games[1]}–${r.games[0]}`, a: { type: "decide-result", resultId: r.id, games: [r.games[1], r.games[0]] }, quiet: true }] });
    }
    for (const d of club.doors.filter((x) => x.state === "shut")) {
      out.push({ key: `door-${d.id}`, tone: "info", eyebrow: "Still shut", title: `${d.name} is shut`, body: "No member code opens it until you reopen it.", actions: [{ label: "Reopen it", a: { type: "door-state", doorId: d.id, state: "open" } }] });
    }
  }
  const live = myGames(club, me).find((b) => b.status === "booked" && b.start - club.settings.graceMinutes * 60_000 <= club.now && club.now < bookingEnd(b));
  if (live) {
    out.push({
      key: `code-${live.id}`, tone: "urgent", eyebrow: `Your game · ${courtName(club, live.courtId)} · ${hhmm(live.start)}`, title: "Show the box this code",
      body: <span className="block text-center font-mono text-5xl tracking-[0.15em] text-text-primary">{club.code.slice(0, 3)} {club.code.slice(3)}</span>,
      actions: [{ label: "Scan it at the box", a: { type: "scan", bookingId: live.id } }],
    });
  }
  for (const b of invitesFor(club, me)) {
    const share = b.partners.find((p) => p.memberId === me)!.shareMinutes;
    out.push({ key: `inv-${b.id}`, tone: "act", eyebrow: `${firstName(club, b.organiserId)} invited you`, title: `${courtName(club, b.courtId)}, ${when(b.start, club.now)}`, body: <>Your share is <strong>{share} minutes</strong>. You have {balance(club, me)}.</>, actions: [{ label: "Join", a: { type: "answer-invite", bookingId: b.id, accept: true } }, { label: "Can't make it", a: { type: "answer-invite", bookingId: b.id, accept: false }, quiet: true }] });
  }
  for (const r of club.results.filter((x) => x.status === "awaiting" && x.playerB === me && x.enteredBy !== me)) {
    out.push({ key: `res-${r.id}`, tone: "act", eyebrow: "Is this right?", title: `${firstName(club, r.playerA)} ${r.games[0]} – ${r.games[1]} you`, body: "It counts on both your records once you confirm.", actions: [{ label: "Yes, confirm", a: { type: "confirm-result", resultId: r.id, agree: true } }, { label: "No, dispute it", a: { type: "confirm-result", resultId: r.id, agree: false }, quiet: true }] });
  }
  const justPlayed = myGames(club, me, true).find((b) => b.status === "checked-in" && bookingEnd(b) <= club.now && club.now - bookingEnd(b) < 6 * 3_600_000);
  if (justPlayed) out.push({ key: `how-${justPlayed.id}`, tone: "nudge", eyebrow: "After your game", title: "How did it go?", actions: [{ label: "Record the result", go: "result" }] });
  const next = myGames(club, me).find((b) => b.status === "booked" && b.id !== live?.id);
  if (next) {
    const late = next.start - club.now < club.settings.lateWindowMinutes * 60_000;
    const back = next.slices * 45 - (late ? Math.floor((next.slices * 45 * club.settings.lateCancelPct) / 100) : 0);
    const who = next.partners.filter((p) => p.status === "accepted").map((p) => firstName(club, p.memberId));
    out.push({ key: `next-${next.id}`, tone: "info", eyebrow: "Your next game", title: `${dayWord(next.start, club.now)} ${hhmm(next.start)} · ${courtName(club, next.courtId)}`, body: <>{who.length ? `With ${who.join(" and ")}. ` : ""}Can't go? Cancelling now gives back <strong>{back} of {next.slices * 45} minutes</strong>.</>, actions: [{ label: "Keep it", quiet: false }, ...(next.organiserId === me ? [{ label: `Cancel · ${back} back`, a: { type: "cancel", bookingId: next.id } as Action, quiet: true }] : [])] });
  }
  if (balance(club, me) < 90) out.push({ key: "low", tone: "nudge", eyebrow: "Running low", title: `${balance(club, me)} minutes left`, body: "That's less than two games.", actions: [{ label: "Top up", go: "topup" }] });
  for (const n of club.notices.filter((x) => x.memberId === me && !x.read).slice(0, 2)) {
    out.push({ key: `note-${n.id}`, tone: "info", eyebrow: "News", title: n.text, actions: [{ label: "Got it", a: { type: "read-notices" } }] });
  }
  const usual = usualSlot(club);
  if (usual) out.push({ key: `usual-${usual.start}`, tone: "nudge", eyebrow: "Your usual?", title: `${dayWord(usual.start, club.now)} ${hhmm(usual.start)}, ${courtName(club, usual.courtId)}`, body: "45 minutes, from your balance.", actions: [{ label: "Book it", a: { type: "book", courtId: usual.courtId, start: usual.start, slices: 1 } }] });
  return out;
}

export function OneThing({ api, role }: { api: ClubApi; role: Role }) {
  const { club, run } = api;
  const [aside, setAside] = useState<string[]>([]);
  const [said, setSaid] = useState<{ text: string; ok: boolean }>();
  const [wizard, setWizard] = useState<Wizard>();
  const all = stack(club, role);
  const items = all.filter((i) => !aside.includes(i.key));
  const top = items[0];

  const doIt = (a: Action) => {
    const out = run(a);
    setSaid({ text: out.said, ok: out.ok });
    return out.ok;
  };

  return (
    <PhoneFrame label="One thing at a time prototype">
      <header className="flex items-center justify-between px-5 pb-2 pt-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-overline text-text-muted">{club.name}</p>
          <p className="font-display text-xl font-heading text-text-primary">{items.length ? `${items.length} thing${items.length === 1 ? "" : "s"} for you` : "All done"}</p>
        </div>
        <div className="text-right">
          <p className="font-display text-2xl font-heading text-text-primary">{balance(club, club.meId)}</p>
          <p className="text-xs text-text-secondary">minutes</p>
        </div>
      </header>
      <div className="relative flex flex-1 flex-col px-4 pb-4">
        <p role="status" aria-live="polite" className={`min-h-[2.5rem] px-1 text-sm ${said ? (said.ok ? "text-success-strong" : "text-danger-strong") : ""}`}>{said?.text}</p>
        {top ? (
          <div className="relative flex-1">
            {items[2] && <div aria-hidden="true" className="absolute inset-x-6 top-4 bottom-0 rounded-3xl border border-border bg-bg-surface/60" />}
            {items[1] && <div aria-hidden="true" className="absolute inset-x-3 top-2 bottom-1 rounded-3xl border border-border bg-bg-surface/80" />}
            <article key={top.key} aria-label={top.eyebrow} className={`relative flex h-full flex-col rounded-3xl border bg-bg-surface p-6 shadow-md ${top.tone === "urgent" ? "border-warning-strong" : "border-border"}`}>
              <p className={`text-sm font-semibold uppercase tracking-overline ${top.tone === "urgent" ? "text-warning-strong" : "text-accent-strong"}`}>{top.eyebrow}</p>
              <h3 className="mt-3 text-3xl leading-tight text-text-primary">{top.title}</h3>
              {top.body && <div className="mt-4 text-lg leading-snug text-text-secondary">{top.body}</div>}
              <div className="mt-auto space-y-2 pt-6">
                {top.actions.map((x) => (
                  <button key={x.label} type="button" className={x.quiet ? bigQuiet : bigPrimary}
                    onClick={() => { if (x.go) setWizard(x.go); else if (x.a) doIt(x.a); else setAside((s) => [...s, top.key]); }}>
                    {x.label}
                  </button>
                ))}
                <button type="button" className="min-h-[44px] w-full text-sm font-semibold text-text-secondary hover:text-text-primary" onClick={() => setAside((s) => [...s, top.key])}>Not now</button>
              </div>
            </article>
          </div>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center text-center">
            <svg viewBox="0 0 64 64" className="h-24 w-24" aria-hidden="true"><circle cx="32" cy="32" r="30" className="fill-success-soft" /><path d="M19 33l9 9 17-19" fill="none" className="stroke-success-strong" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" /></svg>
            <p className="mt-4 font-display text-2xl font-heading text-text-primary">Nothing needs you.</p>
            <p className="mt-1 text-text-secondary">{role === "admin" ? "The club is running itself." : "Enjoy your day."}</p>
            {aside.length > 0 && <button type="button" className="mt-4 text-sm font-semibold text-accent-strong underline" onClick={() => setAside([])}>Bring back {aside.length} put aside</button>}
          </div>
        )}
        <button type="button" className={`${bigPrimary} mt-3 bg-text-primary text-bg-surface hover:bg-text-primary/90`} onClick={() => setWizard("menu")}>I want to…</button>
      </div>
      {wizard && <WizardSheet start={wizard} club={club} role={role} doIt={doIt} close={() => setWizard(undefined)} />}
    </PhoneFrame>
  );
}

function Option({ children, onClick, on = false }: { children: ReactNode; onClick: () => void; on?: boolean }) {
  return (
    <button type="button" aria-pressed={on || undefined} onClick={onClick} className={`flex min-h-[56px] w-full items-center gap-3 rounded-2xl border-2 px-4 text-left text-lg font-semibold ${on ? "border-primary bg-accent-soft text-text-primary" : "border-border bg-bg-surface text-text-primary hover:border-control"}`}>{children}</button>
  );
}

function WizardSheet({ start, club, role, doIt, close }: { start: Wizard; club: Club; role: Role; doIt: (a: Action) => boolean; close: () => void }) {
  const [screen, setScreen] = useState<Wizard>(start);
  const [day, setDay] = useState<number>();
  const [time, setTime] = useState<number>();
  const [slices, setSlices] = useState<number>();
  const [who, setWho] = useState<string>();
  const [with_, setWith] = useState<string[]>([]);
  const finish = (a: Action) => { if (doIt(a)) close(); };
  const others = club.members.filter((m) => m.id !== club.meId && m.status !== "pending" && m.status !== "rejected");

  let q: string;
  let body: ReactNode;
  switch (screen) {
    case "menu":
      q = "I want to…";
      body = (
        <>
          <Option onClick={() => setScreen("play")}>🎾 Play</Option>
          <Option onClick={() => setScreen("topup")}>➕ Top up my minutes</Option>
          <Option onClick={() => setScreen("minutes")}>🧾 See my minutes</Option>
          <Option onClick={() => setScreen("door")}>🚪 Open the door</Option>
          <Option onClick={() => setScreen("result")}>🏆 Record a result</Option>
          <Option onClick={() => setScreen("details")}>🙂 Change my details</Option>
          {role === "admin" && (
            <>
              <p className="pt-2 text-xs font-semibold uppercase tracking-overline text-text-muted">For the club</p>
              <Option onClick={() => setScreen("member")}>👤 Find a member</Option>
              <Option onClick={() => setScreen("sell")}>💳 Sell a package</Option>
              <Option onClick={() => { setWho(undefined); setScreen("play"); }}>📅 Book for a member</Option>
              <Option onClick={() => setScreen("everything")}>🗂️ Everything else</Option>
            </>
          )}
        </>
      );
      break;
    case "play": {
      if (day === undefined) {
        q = "Which day?";
        body = [0, 1, 2, 3, 4, 5, 6].map((i) => {
          const d = startOfDay(club.now) + i * 86_400_000;
          return <Option key={i} onClick={() => setDay(d)}>{dayWord(d, club.now)}</Option>;
        });
      } else if (time === undefined) {
        q = `What time ${dayWord(day, club.now).toLowerCase()}?`;
        const times = daySlots(day).filter((t) => t > club.now && freeSlots(club, t, { day }).some((s) => s.start === t));
        body = times.length ? <div className="grid grid-cols-3 gap-2">{times.map((t) => <button key={t} type="button" className="min-h-[56px] rounded-2xl border-2 border-border bg-bg-surface text-lg font-semibold text-text-primary hover:border-control" onClick={() => setTime(t)}>{hhmm(t)}</button>)}</div> : <p className="text-lg text-text-secondary">Nothing free that day.</p>;
      } else if (slices === undefined) {
        q = "How long?";
        body = (
          <>
            <Option onClick={() => setSlices(1)}>45 minutes</Option>
            <Option onClick={() => setSlices(2)}>90 minutes</Option>
          </>
        );
      } else {
        const court = freeSlots(club, time, { day, slices }).find((s) => s.start === time);
        q = role === "admin" ? "For whom, and with whom?" : "With anyone?";
        body = (
          <>
            {role === "admin" && (
              <div className="space-y-2">
                <p className="text-sm font-semibold text-text-secondary">Booking for</p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" aria-pressed={!who} className={`min-h-[44px] rounded-full border-2 px-4 font-semibold ${!who ? "border-primary bg-accent-soft" : "border-border"}`} onClick={() => setWho(undefined)}>Me</button>
                  {others.filter((m) => m.status === "active").map((m) => <button key={m.id} type="button" aria-pressed={who === m.id} className={`min-h-[44px] rounded-full border-2 px-4 font-semibold ${who === m.id ? "border-primary bg-accent-soft" : "border-border"}`} onClick={() => setWho(m.id)}>{firstName(club, m.id)}</button>)}
                </div>
                <p className="pt-2 text-sm font-semibold text-text-secondary">Playing with</p>
              </div>
            )}
            {others.filter((m) => m.status === "active").map((m) => {
              const on = with_.includes(m.id);
              return <Option key={m.id} on={on} onClick={() => setWith((w) => (on ? w.filter((x) => x !== m.id) : [...w, m.id]))}><Avatar name={m.name} size="sm" /> {m.name}</Option>;
            })}
            <div className="sticky bottom-0 bg-bg-app pt-2">
              <p className="mb-2 text-center text-text-secondary">{court ? `${courtName(club, court.courtId)} · ${dayWord(time, club.now)} ${hhmm(time)} · ${slices * 45} minutes` : "That time just went."}</p>
              <button type="button" className={bigPrimary} disabled={!court} onClick={() => court && finish({ type: "book", courtId: court.courtId, start: time, slices, partners: with_, forId: who })}>
                Book it{with_.length ? ` and invite ${with_.length}` : ""}
              </button>
            </div>
          </>
        );
      }
      break;
    }
    case "topup":
      q = "Which package?";
      body = club.packages.filter((p) => !p.archived).map((p) => <Option key={p.id} onClick={() => finish({ type: "buy", packageId: p.id })}><span className="flex-1">{p.name}<span className="block text-sm font-normal text-text-secondary">{p.minutes} minutes</span></span>{rand(priceFor(club, club.meId, p))}</Option>);
      break;
    case "minutes":
      q = `${balance(club, club.meId)} minutes`;
      body = <ul className="divide-y divide-border rounded-2xl border border-border bg-bg-surface">{club.ledger.filter((e) => e.memberId === club.meId).map((e) => <li key={e.id} className="flex justify-between gap-3 px-4 py-3"><span className="min-w-0 text-text-primary">{e.reason}<span className="block text-xs text-text-muted">{when(e.at, club.now)}</span></span><span className={`font-mono ${e.minutes > 0 ? "text-success-strong" : "text-text-primary"}`}>{e.minutes > 0 ? "+" : ""}{e.minutes}</span></li>)}</ul>;
      break;
    case "door":
      q = "Which door?";
      body = club.doors.map((d) => <Option key={d.id} onClick={() => finish({ type: "door", doorId: d.id })}>{d.name}</Option>);
      break;
    case "result":
      q = "Who did you play, and how did it end?";
      body = (
        <>
          {others.filter((m) => m.status === "active").map((m) => <Option key={m.id} on={who === m.id} onClick={() => setWho(m.id)}>{m.name}</Option>)}
          <div className="grid grid-cols-3 gap-2 pt-2">
            {([[3, 0], [3, 1], [3, 2], [2, 3], [1, 3], [0, 3]] as [number, number][]).map((g) => <button key={g.join()} type="button" disabled={!who} className="min-h-[56px] rounded-2xl border-2 border-border bg-bg-surface text-lg font-semibold text-text-primary disabled:opacity-40" onClick={() => who && finish({ type: "result", opponentId: who, games: g })}>{g[0]}–{g[1]}</button>)}
          </div>
        </>
      );
      break;
    case "details":
      q = "Your details";
      body = <><Option onClick={() => undefined}>📷 Change my photo</Option><Option onClick={() => undefined}>🔑 Change my password</Option><Option onClick={() => undefined}>👆 Sign in with my face or finger</Option><p className="text-sm text-text-secondary">Each opens one screen with one question. (Not built in this prototype.)</p></>;
      break;
    case "member": {
      q = who ? member(club, who).name : "Who?";
      const m = who ? member(club, who) : undefined;
      body = m ? (
        <div className="space-y-3">
          <div className="flex items-center gap-3"><Avatar name={m.name} size="lg" /><div><p className="text-lg font-semibold text-text-primary">{balance(club, m.id)} minutes</p><Pill tone={m.status === "active" ? "good" : "bad"}>{m.status}</Pill> {m.admin && <Pill tone="info">admin</Pill>}</div></div>
          {m.status === "active" ? <Option onClick={() => doIt({ type: "suspend", memberId: m.id, reason: "Asked by the committee" })}>⏸️ Suspend</Option> : <Option onClick={() => doIt({ type: "reactivate", memberId: m.id })}>▶️ Reactivate</Option>}
          <Option onClick={() => doIt({ type: "make-admin", memberId: m.id, admin: !m.admin })}>{m.admin ? "Remove as administrator" : "⭐ Make administrator"}</Option>
          <Option onClick={() => doIt({ type: "adjust", memberId: m.id, minutes: 45, reason: "Goodwill from the desk" })}>🎁 Give 45 minutes</Option>
          <p className="pt-1 text-sm font-semibold text-text-secondary">Groups</p>
          {club.groups.map((g) => { const on = m.groups.includes(g.id); return <Option key={g.id} on={on} onClick={() => doIt({ type: "group", memberId: m.id, groupId: g.id, inGroup: !on })}>{on ? "✓ " : ""}{g.name} <span className="ml-auto text-sm font-normal text-text-secondary">{g.discountPct}% off</span></Option>; })}
        </div>
      ) : others.map((x) => <Option key={x.id} onClick={() => setWho(x.id)}><Avatar name={x.name} size="sm" /> {x.name}</Option>);
      break;
    }
    case "sell":
      q = who ? `Sell to ${firstName(club, who)}` : "Sell to whom?";
      body = who
        ? club.packages.filter((p) => !p.archived).map((p) => <Option key={p.id} onClick={() => finish({ type: "buy", packageId: p.id, forId: who })}><span className="flex-1">{p.name}</span>{rand(priceFor(club, who, p))}</Option>)
        : others.filter((m) => m.status === "active").map((x) => <Option key={x.id} onClick={() => setWho(x.id)}>{x.name}</Option>);
      break;
    case "everything":
      q = "Everything else";
      body = (
        <div className="space-y-4">
          <section className="space-y-2"><p className="text-sm font-semibold text-text-secondary">Courts</p>{club.courts.map((c) => (
            <div key={c.id} className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-bg-surface p-3">
              <span className="flex-1 font-semibold text-text-primary">{c.name} {c.lit && <Pill tone="warn">lit</Pill>} {!c.boxOnline && <Pill tone="bad">offline</Pill>} {c.hidden && <Pill>hidden</Pill>}</span>
              <button type="button" className="min-h-[44px] rounded-xl border border-control px-3 text-sm font-semibold" onClick={() => doIt({ type: "lights", courtId: c.id, on: !c.lit })}>Lights {c.lit ? "off" : "on"}</button>
              <button type="button" className="min-h-[44px] rounded-xl border border-control px-3 text-sm font-semibold" onClick={() => doIt({ type: "hide-court", courtId: c.id, hidden: !c.hidden })}>{c.hidden ? "Open" : "Hide"}</button>
            </div>))}</section>
          <section className="space-y-2"><p className="text-sm font-semibold text-text-secondary">Doors</p>{club.doors.map((d) => <Option key={d.id} onClick={() => doIt({ type: "door-state", doorId: d.id, state: d.state === "shut" ? "open" : "shut" })}>{d.state === "shut" ? `🔓 Reopen ${d.name}` : `🔒 Shut ${d.name}`}</Option>)}</section>
          <section className="space-y-1"><p className="text-sm font-semibold text-text-secondary">The club's rules</p>{(Object.keys(SETTING_WORDS) as (keyof Settings)[]).map((k) => <p key={k} className="flex justify-between gap-2 text-text-primary"><span>{SETTING_WORDS[k]}</span><strong>{club.settings[k]}</strong></p>)}</section>
          <section className="space-y-1"><p className="text-sm font-semibold text-text-secondary">What changed</p>{club.changes.slice(0, 5).map((c) => <p key={c.id} className="text-sm text-text-primary">{c.text}</p>)}</section>
          <p className="text-sm text-text-secondary">Also here in the product: transactions and reports, new boards and the device key, the demo club, and sending events to other systems.</p>
        </div>
      );
      break;
  }

  return (
    <div role="dialog" aria-modal="true" aria-label={q} className="absolute inset-0 z-10 flex flex-col bg-bg-app">
      <div className="flex items-center gap-2 px-4 pt-4">
        <button type="button" className="min-h-[44px] rounded-xl px-3 font-semibold text-accent-strong" onClick={() => {
          if (screen === "play" && slices !== undefined) setSlices(undefined);
          else if (screen === "play" && time !== undefined) setTime(undefined);
          else if (screen === "play" && day !== undefined) setDay(undefined);
          else if ((screen === "member" || screen === "sell" || screen === "result") && who) setWho(undefined);
          else if (screen !== "menu" && start === "menu") setScreen("menu");
          else close();
        }}>‹ Back</button>
        <button type="button" className="ml-auto min-h-[44px] rounded-xl px-3 font-semibold text-text-secondary" onClick={close}>Close</button>
      </div>
      <h3 className="px-5 pb-3 pt-2 text-3xl text-text-primary">{q}</h3>
      <div className="flex-1 space-y-2 overflow-y-auto px-4 pb-6">{body}</div>
    </div>
  );
}
