import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  SETTING_WORDS, balance, bookingEnd, courtName, firstName, freeSlots, invitesFor, member, myGames, priceFor, rand, startOfDay, when,
  type Action, type Club, type Role, type Settings,
} from "../club";
import { parse, type Intent } from "../intent";
import type { ClubApi } from "../useClub";
import { btn, hhmm } from "../format";
import { Avatar, PhoneFrame, Pill } from "../ui";

/**
 * Concept 1 — Ask the club. One conversation is the whole interface. What someone types becomes an
 * intent; the reply is a CARD that renders from the live club (so it updates after an action) and
 * carries the buttons that finish the job. Only a button moves minutes — never the text alone.
 */

type Card =
  | { k: "slots"; slots: { courtId: number; start: number }[]; slices: number; withIds: string[]; forId?: string }
  | { k: "wallet" } | { k: "games" } | { k: "code" } | { k: "door" } | { k: "invites" } | { k: "notices" }
  | { k: "new-result"; opponentId?: string; games?: [number, number] } | { k: "stats" } | { k: "profile" } | { k: "howto" } | { k: "help" }
  | { k: "applicants" } | { k: "member"; id: string } | { k: "groups" } | { k: "lights" } | { k: "courts" } | { k: "faults" } | { k: "doors" }
  | { k: "sell"; memberId?: string; packageId?: string } | { k: "adjust"; memberId: string; minutes: number; reason: string }
  | { k: "books" } | { k: "record" } | { k: "settings"; key?: keyof Settings; value?: number } | { k: "disputes" };

interface Msg { id: number; from: "me" | "club"; text?: string; tone?: "ok" | "no"; card?: Card }

let msgSeq = 0;
const say = (text: string, card?: Card, tone?: "ok" | "no"): Msg => ({ id: ++msgSeq, from: "club", text, card, tone });

function greeting(club: Club, role: Role): Msg[] {
  const name = firstName(club, club.meId);
  if (role === "admin") {
    const waiting = club.members.filter((m) => m.status === "pending").length;
    const faults = club.faults.filter((f) => !f.resolved).length;
    return [say(`Evening, ${name}. You're looking after ${club.name}. ${waiting} ${waiting === 1 ? "person is" : "people are"} waiting to join and ${faults} court box${faults === 1 ? " needs" : "es need"} a look. Ask me anything, or tap a suggestion.`)];
  }
  const next = myGames(club, club.meId)[0];
  return [say(`Hi ${name}. You have ${balance(club, club.meId)} minutes${next ? ` and a game ${when(next.start, club.now)} on ${courtName(club, next.courtId)}` : ""}. What would you like to do?`)];
}

function suggestions(club: Club, role: Role): string[] {
  if (role === "admin") {
    const waiting = club.members.filter((m) => m.status === "pending").length;
    return [
      ...(waiting ? [`Who's waiting? (${waiting})`] : []),
      ...(club.faults.some((f) => !f.resolved) ? ["Any faults?"] : []),
      "Lights", "Find Pieter", "Sell Aisha a 10-game pack", "Give Sam 45 minutes for the broken light",
      "Book Court 1 tomorrow 6pm for Aisha", "Disputes", "Shut the front door", "What changed?", "Settings", "Groups", "Courts", "Transactions",
    ];
  }
  const live = myGames(club, club.meId).find((b) => b.start - 15 * 60_000 <= club.now && club.now < bookingEnd(b));
  const invites = invitesFor(club, club.meId).length;
  return [
    ...(live ? ["My code"] : []),
    ...(invites ? [`Invites (${invites})`] : []),
    "Book a court tomorrow at 6 with Sam", "How many minutes do I have?", "My games", "Open the door",
    "I beat Sam 3-1", "How am I doing?", "Notifications", "My profile", "How does it work?",
  ];
}

export function AskTheClub({ api, role }: { api: ClubApi; role: Role }) {
  const { club, run } = api;
  const [msgs, setMsgs] = useState<Msg[]>(() => greeting(club, role));
  const [text, setText] = useState("");
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView?.({ block: "end" });
  }, [msgs.length]);

  const doIt = (a: Action) => {
    const out = run(a);
    setMsgs((m) => [...m, say(out.said, undefined, out.ok ? "ok" : "no")]);
    return out.ok;
  };

  const ask = (raw: string) => {
    const q = raw.replace(/\s*\(\d+\)$/, "").trim();
    if (!q) return;
    const people = club.members.filter((m) => m.id !== club.meId).map((m) => ({ id: m.id, name: m.name }));
    const reply = answer(parse(q, club.now, people, role), club, role);
    setMsgs((m) => [...m, { id: ++msgSeq, from: "me", text: q }, ...reply]);
    setText("");
  };

  return (
    <PhoneFrame label="Ask the club prototype">
      <header className="flex items-center gap-3 border-b border-border bg-brand-strong px-4 py-3 text-brand-ink">
        <span aria-hidden="true" className="flex h-9 w-9 items-center justify-center rounded-full bg-white/95 font-display text-sm font-heading text-brand-strong">CS</span>
        <div className="min-w-0">
          <p className="truncate font-semibold leading-tight">{club.name}</p>
          <p className="text-xs text-brand-ink/80">{role === "admin" ? "Club assistant · administrator" : "Club assistant"}</p>
        </div>
      </header>
      <div className="flex-1 space-y-3 overflow-y-auto px-3 py-4" aria-live="polite" aria-label="Conversation">
        {msgs.map((m) => (
          <div key={m.id} className={`flex ${m.from === "me" ? "justify-end" : "justify-start"}`}>
            <div className={`max-w-[88%] space-y-2 ${m.from === "me" ? "" : "w-full"}`}>
              {m.text && (
                <p className={`rounded-2xl px-3.5 py-2 text-[15px] leading-snug ${m.from === "me" ? "ml-auto rounded-br-sm bg-primary text-primary-ink" : m.tone === "no" ? "rounded-bl-sm bg-danger-soft text-danger-strong" : m.tone === "ok" ? "rounded-bl-sm bg-success-soft text-success-strong" : "rounded-bl-sm bg-bg-surface text-text-primary shadow-xs"}`}>
                  {m.text}
                </p>
              )}
              {m.card && <CardView card={m.card} club={club} role={role} doIt={doIt} ask={ask} />}
            </div>
          </div>
        ))}
        <div ref={end} />
      </div>
      <div className="border-t border-border bg-bg-surface">
        <div className="flex gap-2 overflow-x-auto px-3 py-2" aria-label="Suggestions">
          {suggestions(club, role).map((s) => (
            <button key={s} type="button" className={btn.chip} onClick={() => ask(s)}>{s}</button>
          ))}
        </div>
        <form className="flex gap-2 px-3 pb-3" onSubmit={(e) => { e.preventDefault(); ask(text); }}>
          <label htmlFor="ask-box" className="sr-only">Ask the club</label>
          <input id="ask-box" value={text} onChange={(e) => setText(e.target.value)} placeholder={role === "admin" ? "e.g. lights off court 1" : "e.g. court on Thursday at 6"}
            className="min-h-[44px] min-w-0 flex-1 rounded-full border border-control bg-bg-app px-4 text-base text-text-primary placeholder:text-text-muted" autoComplete="off" />
          <button type="submit" className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-ink" aria-label="Send">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
        </form>
      </div>
    </PhoneFrame>
  );
}

function answer(i: Intent, club: Club, role: Role): Msg[] {
  switch (i.kind) {
    case "book": {
      const day = i.day ?? (i.hour !== undefined ? startOfDay(club.now) : undefined);
      const target = day !== undefined ? day + ((i.hour ?? 18) * 60 + (i.minute ?? 0)) * 60_000 : club.now;
      const from = Math.max(club.now, target - 2 * 3_600_000);
      let slots = freeSlots(club, from, { day, slices: i.slices }).filter((s) => i.courtId === undefined || s.courtId === i.courtId);
      slots = slots.sort((a, b) => Math.abs(a.start - target) - Math.abs(b.start - target) || a.courtId - b.courtId).slice(0, 3).sort((a, b) => a.start - b.start || a.courtId - b.courtId);
      if (!slots.length) return [say("Nothing free then, I'm afraid. Try another day or time.")];
      const withWords = i.withIds.length ? ` with ${i.withIds.map((id) => firstName(club, id)).join(" and ")}` : "";
      const forWords = i.forId ? ` for ${member(club, i.forId).name}` : "";
      return [say(`Here's what's free nearest that time${withWords}${forWords} — ${i.slices * 45} minutes each. Tap one to book it.`, { k: "slots", slots, slices: i.slices, withIds: i.withIds, forId: i.forId })];
    }
    case "wallet": return [say(`You have ${balance(club, club.meId)} minutes.`, { k: "wallet" })];
    case "games": return [say("Your games coming up:", { k: "games" })];
    case "code": return [say("Show this at the court box — the same code opens the door.", { k: "code" })];
    case "door": return [say("Which door?", { k: "door" })];
    case "invites": return [say("Waiting for your answer:", { k: "invites" })];
    case "notices": return [say("Here's what's new:", { k: "notices" })];
    case "result": return [say("Let's record it. It counts once your opponent confirms.", { k: "new-result", opponentId: i.opponentId, games: i.games })];
    case "stats": return [say("Your game so far:", { k: "stats" })];
    case "profile": return [say("Your details:", { k: "profile" })];
    case "howto": return [say("", { k: "howto" })];
    case "help": case "unknown":
      return [say(role === "admin" ? "I can look after members, money, courts, lights, doors and the club's settings. Try one of these:" : "I can book courts, look after your minutes, your games, partners and results. Try one of these:", { k: "help" })];
    case "applicants": return [say("Waiting to join:", { k: "applicants" })];
    case "member": return i.memberId ? [say("", { k: "member", id: i.memberId })] : [say("Who? Say their name, like “find Sam”.")];
    case "groups": return [say("The club's groups — a member pays the lowest discount among their groups.", { k: "groups" })];
    case "lights": {
      if (i.courtId !== undefined && i.on !== undefined) return [say(`Switch ${courtName(club, i.courtId)} lights ${i.on ? "on" : "off"}?`, { k: "lights" })];
      return [say("The courts right now:", { k: "lights" })];
    }
    case "courts": return [say("Courts open for booking:", { k: "courts" })];
    case "faults": return [say("Boards that need a look:", { k: "faults" })];
    case "doors": return [say(i.state ? `Here are the doors — tap to ${i.state === "shut" ? "shut" : "reopen"}.` : "The doors:", { k: "doors" })];
    case "sell": return [say("Sell at the desk — the member's own price is shown.", { k: "sell", memberId: i.memberId, packageId: i.packageId })];
    case "adjust":
      if (!i.memberId || !i.minutes) return [say("Say who and how many, like “give Sam 45 minutes for the broken light”.")];
      return [say("Check this before I do it:", { k: "adjust", memberId: i.memberId, minutes: i.minutes, reason: i.reason ?? "" })];
    case "books": return [say("This month at the club:", { k: "books" })];
    case "record": return [say("What changed, newest first:", { k: "record" })];
    case "settings": return [say(i.key && i.value !== undefined ? "Check this before I save it:" : "The club's rules:", { k: "settings", key: i.key, value: i.value })];
    case "disputes": return [say("Results the players disagree on:", { k: "disputes" })];
  }
}

function Box({ children }: { children: ReactNode }) {
  return <div className="space-y-2 rounded-2xl border border-border bg-bg-surface p-3 text-sm text-text-primary shadow-xs">{children}</div>;
}

function Row({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-2 border-t border-border pt-2 first:border-0 first:pt-0">{children}</div>;
}

function CardView({ card, club, role, doIt, ask }: { card: Card; club: Club; role: Role; doIt: (a: Action) => boolean; ask: (q: string) => void }) {
  const [reason, setReason] = useState("");
  const [pick, setPick] = useState<string | undefined>(undefined);
  const [games, setGames] = useState<[number, number]>(card.k === "new-result" && card.games ? card.games : [3, 1]);
  const others = club.members.filter((m) => m.id !== club.meId && m.status === "active");

  switch (card.k) {
    case "slots":
      return (
        <Box>
          {card.slots.map((s) => (
            <Row key={`${s.courtId}-${s.start}`}>
              <span className="flex-1"><strong>{courtName(club, s.courtId)}</strong> · {when(s.start, club.now)}</span>
              <button type="button" className={btn.primary} onClick={() => doIt({ type: "book", courtId: s.courtId, start: s.start, slices: card.slices, partners: card.withIds, forId: card.forId })}>Book</button>
            </Row>
          ))}
        </Box>
      );
    case "wallet": {
      const mine = club.ledger.filter((e) => e.memberId === club.meId).slice(0, 4);
      return (
        <Box>
          <p className="text-3xl font-display font-heading">{balance(club, club.meId)} <span className="text-base font-sans font-normal text-text-secondary">minutes</span></p>
          <ul className="space-y-1 text-text-secondary">
            {mine.map((e) => <li key={e.id} className="flex justify-between gap-2"><span className="truncate">{e.reason}</span><span className={e.minutes > 0 ? "text-success-strong" : ""}>{e.minutes > 0 ? "+" : ""}{e.minutes}</span></li>)}
          </ul>
          <p className="pt-1 font-semibold">Top up at your price</p>
          {club.packages.filter((p) => !p.archived).map((p) => (
            <Row key={p.id}>
              <span className="flex-1">{p.name} · {p.minutes} min</span>
              <button type="button" className={btn.quiet} onClick={() => doIt({ type: "buy", packageId: p.id })}>Buy {rand(priceFor(club, club.meId, p))}</button>
            </Row>
          ))}
        </Box>
      );
    }
    case "games": {
      const gs = myGames(club, club.meId);
      if (!gs.length) return <Box>No games booked. <button type="button" className="font-semibold text-accent-strong underline" onClick={() => ask("book a court tomorrow at 6")}>Book one</button></Box>;
      return (
        <Box>
          {gs.map((b) => {
            const late = b.start - club.now < club.settings.lateWindowMinutes * 60_000;
            const back = b.slices * 45 - (late ? Math.floor((b.slices * 45 * club.settings.lateCancelPct) / 100) : 0);
            return (
              <Row key={b.id}>
                <div className="min-w-0 flex-1">
                  <p><strong>{courtName(club, b.courtId)}</strong> · {when(b.start, club.now)}</p>
                  <p className="text-xs text-text-secondary">
                    {b.organiserId === club.meId ? "You organise" : `${firstName(club, b.organiserId)} organises`}
                    {b.partners.filter((p) => p.status !== "declined").map((p) => ` · ${firstName(club, p.memberId)} ${p.status === "accepted" ? "✓" : "(invited)"}`)}
                  </p>
                </div>
                {b.status === "checked-in" ? <Pill tone="good">Playing</Pill> : b.organiserId === club.meId && (
                  <button type="button" className={btn.danger} onClick={() => doIt({ type: "cancel", bookingId: b.id })}>Cancel · {back} back</button>
                )}
              </Row>
            );
          })}
        </Box>
      );
    }
    case "code": {
      const next = myGames(club, club.meId).find((b) => b.status !== "checked-in");
      return (
        <Box>
          <p className="text-center font-mono text-4xl tracking-[0.2em]">{club.code.slice(0, 3)} {club.code.slice(3)}</p>
          <p className="text-center text-xs text-text-secondary">Type it on the court box, or scan the QR in the product.</p>
          {next && (
            <Row>
              <span className="flex-1 text-text-secondary">Try it: at the box for {courtName(club, next.courtId)}</span>
              <button type="button" className={btn.primary} onClick={() => doIt({ type: "scan", bookingId: next.id })}>Scan at the box</button>
            </Row>
          )}
        </Box>
      );
    }
    case "door":
      return (
        <Box>
          {club.doors.map((d) => (
            <Row key={d.id}><span className="flex-1">{d.name}</span><button type="button" className={btn.primary} onClick={() => doIt({ type: "door", doorId: d.id })}>Open</button></Row>
          ))}
        </Box>
      );
    case "invites": {
      const inv = invitesFor(club, club.meId);
      if (!inv.length) return <Box>No invites waiting.</Box>;
      return (
        <Box>
          {inv.map((b) => {
            const share = b.partners.find((p) => p.memberId === club.meId)!.shareMinutes;
            return (
              <div key={b.id} className="space-y-2">
                <p><strong>{firstName(club, b.organiserId)}</strong> invited you: {courtName(club, b.courtId)}, {when(b.start, club.now)}. Your share is {share} minutes.</p>
                <div className="flex gap-2">
                  <button type="button" className={btn.primary} onClick={() => doIt({ type: "answer-invite", bookingId: b.id, accept: true })}>Join</button>
                  <button type="button" className={btn.quiet} onClick={() => doIt({ type: "answer-invite", bookingId: b.id, accept: false })}>Can't make it</button>
                </div>
              </div>
            );
          })}
        </Box>
      );
    }
    case "notices": {
      const ns = club.notices.filter((n) => n.memberId === club.meId).slice(0, 6);
      const waiting = club.results.filter((r) => r.status === "awaiting" && r.playerB === club.meId && r.enteredBy !== club.meId);
      return (
        <Box>
          {ns.map((n) => <p key={n.id} className={n.read ? "text-text-secondary" : "font-semibold"}>{n.text}</p>)}
          {waiting.map((r) => (
            <Row key={r.id}>
              <span className="flex-1">{firstName(club, r.playerA)} says {r.games[0]}–{r.games[1]} to them.</span>
              <button type="button" className={btn.primary} onClick={() => doIt({ type: "confirm-result", resultId: r.id, agree: true })}>Confirm</button>
              <button type="button" className={btn.quiet} onClick={() => doIt({ type: "confirm-result", resultId: r.id, agree: false })}>Dispute</button>
            </Row>
          ))}
          <button type="button" className="text-xs font-semibold text-accent-strong underline" onClick={() => doIt({ type: "read-notices" })}>Mark all read</button>
        </Box>
      );
    }
    case "new-result": {
      const opp = pick ?? card.opponentId;
      return (
        <Box>
          <p className="font-semibold">Who did you play?</p>
          <div className="flex flex-wrap gap-1.5">
            {others.map((m) => <button key={m.id} type="button" aria-pressed={opp === m.id} className={`${btn.chip} ${opp === m.id ? "border-primary bg-accent-soft" : ""}`} onClick={() => setPick(m.id)}>{firstName(club, m.id)}</button>)}
          </div>
          <p className="font-semibold">Games (you – them)</p>
          <div className="flex flex-wrap gap-1.5">
            {([[3, 0], [3, 1], [3, 2], [2, 3], [1, 3], [0, 3]] as [number, number][]).map((g) => (
              <button key={g.join()} type="button" aria-pressed={games.join() === g.join()} className={`${btn.chip} ${games.join() === g.join() ? "border-primary bg-accent-soft" : ""}`} onClick={() => setGames(g)}>{g[0]}–{g[1]}</button>
            ))}
          </div>
          <button type="button" className={btn.primary} disabled={!opp} onClick={() => opp && doIt({ type: "result", opponentId: opp, games })}>Record {games[0]}–{games[1]}</button>
        </Box>
      );
    }
    case "stats": {
      const mine = club.results.filter((r) => r.status === "confirmed" && (r.playerA === club.meId || r.playerB === club.meId));
      const won = mine.filter((r) => (r.playerA === club.meId ? r.games[0] > r.games[1] : r.games[1] > r.games[0])).length;
      const played = myGames(club, club.meId, true).filter((b) => b.status === "checked-in").length;
      return (
        <Box>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div><p className="text-2xl font-display font-heading">{mine.length}</p><p className="text-xs text-text-secondary">matches</p></div>
            <div><p className="text-2xl font-display font-heading">{won}</p><p className="text-xs text-text-secondary">won</p></div>
            <div><p className="text-2xl font-display font-heading">{played}</p><p className="text-xs text-text-secondary">games played</p></div>
          </div>
        </Box>
      );
    }
    case "profile":
      return (
        <Box>
          <div className="flex items-center gap-3"><Avatar name={member(club, club.meId).name} /><div><p className="font-semibold">{member(club, club.meId).name}</p><p className="text-xs text-text-secondary">{member(club, club.meId).membershipNo}</p></div></div>
          <p className="text-text-secondary">In the product, “change my photo”, “change my password” or “add a passkey” opens just that one thing here.</p>
        </Box>
      );
    case "howto":
      return (
        <Box>
          <p><strong>Minutes are your money here.</strong> Buy a package; a game costs exactly the minutes you play.</p>
          <p><strong>Book</strong> and the minutes are taken. Cancel and they come back — less {club.settings.lateCancelPct}% within {club.settings.lateWindowMinutes / 60} hours. Once the lights have been on, nothing comes back.</p>
          <p><strong>At the court</strong>, your code switches the lights on. Partners split the minutes.</p>
        </Box>
      );
    case "help":
      return (
        <Box>
          <div className="flex flex-wrap gap-1.5">{suggestions(club, role).slice(0, 8).map((s) => <button key={s} type="button" className={btn.chip} onClick={() => ask(s)}>{s}</button>)}</div>
        </Box>
      );
    case "applicants": {
      const ps = club.members.filter((m) => m.status === "pending");
      if (!ps.length) return <Box>Nobody is waiting. 🎉</Box>;
      return (
        <Box>
          {ps.map((m) => (
            <div key={m.id} className="space-y-2 border-t border-border pt-2 first:border-0 first:pt-0">
              <div className="flex items-center gap-3"><Avatar name={m.name} /><div><p className="font-semibold">{m.name}</p><p className="text-xs text-text-secondary">{m.membershipNo} · applied {m.appliedAt ? when(m.appliedAt, club.now) : ""}</p></div></div>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={btn.primary} onClick={() => doIt({ type: "approve", memberId: m.id })}>Approve</button>
                <input aria-label={`Reason for turning down ${m.name}`} placeholder="Reason, if turning down" value={pick === m.id ? reason : ""} onChange={(e) => { setPick(m.id); setReason(e.target.value); }}
                  className="min-h-[44px] min-w-0 flex-1 rounded-lg border border-control bg-bg-app px-2" />
                <button type="button" className={btn.danger} onClick={() => doIt({ type: "reject", memberId: m.id, reason: pick === m.id ? reason : "" })}>Turn down</button>
              </div>
            </div>
          ))}
        </Box>
      );
    }
    case "member": {
      const m = member(club, card.id);
      return (
        <Box>
          <div className="flex items-center gap-3">
            <Avatar name={m.name} />
            <div className="min-w-0 flex-1"><p className="font-semibold">{m.name} {m.admin && <Pill tone="info">admin</Pill>}</p><p className="text-xs text-text-secondary">{m.membershipNo} · {balance(club, m.id)} minutes</p></div>
            <Pill tone={m.status === "active" ? "good" : m.status === "pending" ? "warn" : "bad"}>{m.status}</Pill>
          </div>
          {m.reason && <p className="text-xs text-text-secondary">Reason: {m.reason}</p>}
          <div className="flex flex-wrap gap-1.5">
            {club.groups.map((g) => {
              const inG = m.groups.includes(g.id);
              return <button key={g.id} type="button" aria-pressed={inG} className={`${btn.chip} ${inG ? "border-primary bg-accent-soft" : ""}`} onClick={() => doIt({ type: "group", memberId: m.id, groupId: g.id, inGroup: !inG })}>{inG ? "✓ " : ""}{g.name}</button>;
            })}
          </div>
          <div className="flex flex-wrap gap-2">
            {m.status === "active" && (
              <>
                <input aria-label="Reason for suspending" placeholder="Reason" value={reason} onChange={(e) => setReason(e.target.value)} className="min-h-[44px] min-w-0 flex-1 rounded-lg border border-control bg-bg-app px-2" />
                <button type="button" className={btn.danger} onClick={() => doIt({ type: "suspend", memberId: m.id, reason })}>Suspend</button>
              </>
            )}
            {m.status === "suspended" && <button type="button" className={btn.primary} onClick={() => doIt({ type: "reactivate", memberId: m.id })}>Reactivate</button>}
            {m.status === "active" && <button type="button" className={btn.quiet} onClick={() => doIt({ type: "make-admin", memberId: m.id, admin: !m.admin })}>{m.admin ? "Remove admin" : "Make admin"}</button>}
          </div>
        </Box>
      );
    }
    case "groups":
      return (
        <Box>
          {club.groups.map((g) => (
            <Row key={g.id}>
              <span className="flex-1 font-semibold">{g.name}</span>
              <Pill tone="info">{g.discountPct}% off</Pill>
              {g.peak && <Pill tone="good">peak priority</Pill>}
              <Pill>{g.dailyCapSlices} games a day</Pill>
              <span className="w-full text-xs text-text-secondary">{club.members.filter((m) => m.groups.includes(g.id)).map((m) => m.name).join(", ") || "Nobody yet"}</span>
            </Row>
          ))}
        </Box>
      );
    case "lights":
      return (
        <Box>
          {club.courts.map((c) => (
            <Row key={c.id}>
              <span className="flex-1"><strong>{c.name}</strong> {c.lit ? <Pill tone="warn">lit</Pill> : <Pill>dark</Pill>} {!c.boxOnline && <Pill tone="bad">box offline</Pill>}</span>
              <button type="button" className={c.lit ? btn.quiet : btn.primary} onClick={() => doIt({ type: "lights", courtId: c.id, on: !c.lit })}>Switch {c.lit ? "off" : "on"}</button>
            </Row>
          ))}
        </Box>
      );
    case "courts":
      return (
        <Box>
          {club.courts.map((c) => (
            <Row key={c.id}>
              <span className="flex-1"><strong>{c.name}</strong> {c.hidden ? <Pill tone="warn">hidden</Pill> : <Pill tone="good">open</Pill>}</span>
              <button type="button" className={btn.quiet} onClick={() => doIt({ type: "hide-court", courtId: c.id, hidden: !c.hidden })}>{c.hidden ? "Open for booking" : "Hide from booking"}</button>
            </Row>
          ))}
        </Box>
      );
    case "faults": {
      const fs = club.faults.filter((f) => !f.resolved);
      if (!fs.length) return <Box>Every board is answering.</Box>;
      return (
        <Box>
          {fs.map((f) => (
            <Row key={f.id}>
              <span className="flex-1">{f.text} <span className="text-text-secondary">since {hhmm(f.at)}</span></span>
              <button type="button" className={btn.primary} onClick={() => doIt({ type: "resolve-fault", faultId: f.id })}>Mark resolved</button>
            </Row>
          ))}
        </Box>
      );
    }
    case "doors":
      return (
        <Box>
          {club.doors.map((d) => (
            <Row key={d.id}>
              <span className="flex-1"><strong>{d.name}</strong> {d.state === "shut" ? <Pill tone="bad">shut</Pill> : <Pill tone="good">open to members</Pill>}</span>
              <button type="button" className={d.state === "shut" ? btn.primary : btn.danger} onClick={() => doIt({ type: "door-state", doorId: d.id, state: d.state === "shut" ? "open" : "shut" })}>{d.state === "shut" ? "Reopen" : "Shut"}</button>
            </Row>
          ))}
          <p className="pt-1 text-xs font-semibold text-text-secondary">Came in recently</p>
          {club.doorLog.slice(0, 4).map((e, n) => <p key={n} className="text-xs text-text-secondary">{hhmm(e.at)} · {member(club, e.memberId).name} · {club.doors.find((d) => d.id === e.doorId)?.name}</p>)}
        </Box>
      );
    case "sell": {
      const who = pick ?? card.memberId;
      return (
        <Box>
          <div className="flex flex-wrap gap-1.5">{others.map((m) => <button key={m.id} type="button" aria-pressed={who === m.id} className={`${btn.chip} ${who === m.id ? "border-primary bg-accent-soft" : ""}`} onClick={() => setPick(m.id)}>{m.name}</button>)}</div>
          {who && club.packages.filter((p) => !p.archived).map((p) => (
            <Row key={p.id}>
              <span className="flex-1">{p.name} · {p.minutes} min {p.id === card.packageId && <Pill tone="info">asked for</Pill>}</span>
              <button type="button" className={btn.primary} onClick={() => doIt({ type: "buy", packageId: p.id, forId: who })}>Sell {rand(priceFor(club, who, p))}</button>
            </Row>
          ))}
        </Box>
      );
    }
    case "adjust":
      return (
        <Box>
          <p>{card.minutes > 0 ? "Give" : "Take back"} <strong>{Math.abs(card.minutes)} minutes</strong> {card.minutes > 0 ? "to" : "from"} <strong>{member(club, card.memberId).name}</strong>{card.reason ? <> — “{card.reason}”</> : ""}. They'll be told.</p>
          <button type="button" className={btn.primary} onClick={() => doIt({ type: "adjust", memberId: card.memberId, minutes: card.minutes, reason: card.reason })}>Yes, do it</button>
        </Box>
      );
    case "books": {
      const month = club.ledger.filter((e) => e.at > club.now - 30 * 86_400_000);
      const sold = month.filter((e) => e.minutes > 0 && /R\d/.test(e.reason));
      const zar = sold.reduce((s, e) => s + Number(e.reason.match(/R(\d+(?:\.\d+)?)/)?.[1] ?? 0), 0);
      return (
        <Box>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div><p className="text-xl font-display font-heading">{rand(zar)}</p><p className="text-xs text-text-secondary">taken</p></div>
            <div><p className="text-xl font-display font-heading">{club.bookings.filter((b) => b.status !== "cancelled").length}</p><p className="text-xs text-text-secondary">games booked</p></div>
            <div><p className="text-xl font-display font-heading">{month.length}</p><p className="text-xs text-text-secondary">movements</p></div>
          </div>
          <p className="text-xs text-text-secondary">In the product a “Download CSV” button sits here for the bookkeeper.</p>
        </Box>
      );
    }
    case "record":
      return <Box>{club.changes.slice(0, 8).map((c) => <p key={c.id}><span className="text-text-secondary">{hhmm(c.at)} · {firstName(club, c.actorId)}:</span> {c.text}</p>)}</Box>;
    case "settings":
      if (card.key && card.value !== undefined) {
        return (
          <Box>
            <p>Change {SETTING_WORDS[card.key]} from <strong>{club.settings[card.key]}</strong> to <strong>{card.value}</strong>?</p>
            <button type="button" className={btn.primary} onClick={() => doIt({ type: "setting", key: card.key!, value: card.value! })}>Save it</button>
          </Box>
        );
      }
      return <Box>{(Object.keys(SETTING_WORDS) as (keyof Settings)[]).map((k) => <p key={k} className="flex justify-between gap-2"><span>{SETTING_WORDS[k]}</span><strong>{club.settings[k]}</strong></p>)}<p className="text-xs text-text-secondary">Say “set the penalty to 25%” to change one.</p></Box>;
    case "disputes": {
      const ds = club.results.filter((r) => r.status === "disputed");
      if (!ds.length) return <Box>No disputes.</Box>;
      return (
        <Box>
          {ds.map((r) => (
            <div key={r.id} className="space-y-2">
              <p>{member(club, r.playerA).name} v {member(club, r.playerB).name}: {firstName(club, r.enteredBy)} entered {r.games[0]}–{r.games[1]}; {firstName(club, r.playerB)} disagrees.</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={btn.primary} onClick={() => doIt({ type: "decide-result", resultId: r.id, games: r.games })}>Stands at {r.games[0]}–{r.games[1]}</button>
                <button type="button" className={btn.quiet} onClick={() => doIt({ type: "decide-result", resultId: r.id, games: [r.games[1], r.games[0]] })}>Make it {r.games[1]}–{r.games[0]}</button>
              </div>
            </div>
          ))}
        </Box>
      );
    }
  }
}
