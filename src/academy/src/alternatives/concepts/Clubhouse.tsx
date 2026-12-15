import { useRef, useState, type ReactNode } from "react";
import {
  SETTING_WORDS, balance, bookingAt, bookingEnd, courtName, daySlots, firstName, invitesFor, isFree, member, myGames, priceFor, rand, startOfDay, when,
  type Action, type Booking, type Club, type Role, type Settings,
} from "../club";
import type { ClubApi } from "../useClub";
import { btn, dayWord, hhmm } from "../format";
import { Avatar, Pill } from "../ui";

/**
 * Concept 3 — The clubhouse. The interface is a live drawing of the building: courts glow when
 * lit and show who is on them, a box fault sits on its court, a shut door is drawn shut. You tap
 * what you would walk up to. A clock drags the whole picture through the next few days, which is
 * how you book: go to the time, tap the free court.
 */

type Place = { k: "court"; id: number } | { k: "door"; id: string } | { k: "desk" } | { k: "board" } | { k: "locker" };

function timeline(club: Club): number[] {
  const out = [club.now];
  for (let d = 0; d < 4; d++) for (const t of daySlots(startOfDay(club.now) + d * 86_400_000)) if (t > club.now) out.push(t);
  return out;
}

export function Clubhouse({ api, role }: { api: ClubApi; role: Role }) {
  const { club, run } = api;
  const [idx, setIdx] = useState(0);
  const [place, setPlace] = useState<Place>();
  const [said, setSaid] = useState<{ text: string; ok: boolean }>();
  const times = timeline(club);
  const t = times[Math.min(idx, times.length - 1)];
  const isNow = idx === 0;

  const doIt = (a: Action) => {
    const out = run(a);
    setSaid({ text: out.said, ok: out.ok });
    return out.ok;
  };
  const panel = useRef<HTMLElement>(null);
  const open = (p: Place) => {
    setPlace(p);
    setSaid(undefined);
    // On a phone the panel sits under the building: bring it into view, as walking up to the thing would.
    if (window.matchMedia?.("(max-width: 1023px)").matches) requestAnimationFrame(() => panel.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };
  const sel = (p: Place) => place && place.k === p.k && ("id" in place ? "id" in p && place.id === p.id : true);
  const unread = club.notices.filter((n) => n.memberId === club.meId && !n.read).length + invitesFor(club, club.meId).length;

  return (
    <div role="region" aria-label="The clubhouse prototype" className="overflow-hidden rounded-2xl border border-border bg-bg-surface shadow-md">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <p className="font-display text-lg font-heading text-text-primary">{club.name}</p>
        <p className="text-sm text-text-secondary">{role === "admin" ? "Administrator view" : `${firstName(club, club.meId)} · ${balance(club, club.meId)} minutes`}</p>
      </div>
      <div className="grid lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div className="space-y-3 p-4">
          {/* The building. */}
          <div className="rounded-xl border-2 border-text-primary/70 bg-bg-app p-3" style={{ backgroundImage: "repeating-linear-gradient(45deg, rgb(var(--color-border) / .35) 0 1px, transparent 1px 14px)" }}>
            <div className="grid grid-cols-3 gap-2">
              {club.courts.map((c) => {
                const b = bookingAt(club, c.id, t);
                const lit = isNow && c.lit;
                const mine = b && (b.organiserId === club.meId || b.partners.some((p) => p.memberId === club.meId && p.status === "accepted"));
                const people = b ? [b.organiserId, ...b.partners.filter((p) => p.status === "accepted").map((p) => p.memberId)] : [];
                return (
                  <button key={c.id} type="button" aria-pressed={!!sel({ k: "court", id: c.id })} onClick={() => open({ k: "court", id: c.id })}
                    aria-label={`${c.name}: ${c.hidden ? "hidden from booking" : b ? `booked by ${member(club, b.organiserId).name}` : "free"}${lit ? ", lights on" : ""}${!c.boxOnline ? ", box offline" : ""}`}
                    className={`relative flex aspect-[3/4] flex-col items-center justify-between rounded-md border-2 p-1.5 text-center transition-shadow ${sel({ k: "court", id: c.id }) ? "ring-4 ring-primary/40" : ""} ${lit ? "border-warning-strong bg-warning-soft shadow-[0_0_28px_rgb(var(--color-warning-strong)/0.55)]" : c.hidden ? "border-dashed border-control bg-bg-muted" : "border-text-primary/60 bg-bg-surface"}`}>
                    <svg viewBox="0 0 60 100" preserveAspectRatio="none" aria-hidden="true" className="pointer-events-none absolute inset-1.5 h-[calc(100%-12px)] w-[calc(100%-12px)] text-text-primary/25">
                      <line x1="0" y1="56" x2="60" y2="56" stroke="currentColor" strokeWidth="1.2" />
                      <line x1="30" y1="56" x2="30" y2="100" stroke="currentColor" strokeWidth="1.2" />
                      <rect x="0" y="56" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.2" />
                      <rect x="45" y="56" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.2" />
                      <line x1="0" y1="1" x2="60" y2="1" stroke="currentColor" strokeWidth="2" />
                    </svg>
                    <span className="relative text-xs font-bold uppercase tracking-wide text-text-primary">{c.name}</span>
                    <span className="relative flex -space-x-2">
                      {people.map((id) => <Avatar key={id} name={member(club, id).name} size="sm" ring />)}
                      {!b && !c.hidden && <span className="rounded-full bg-success-soft px-2 py-0.5 text-[11px] font-semibold text-success-strong">free</span>}
                      {c.hidden && <span className="text-[11px] text-text-muted">closed</span>}
                    </span>
                    <span className="relative flex min-h-[20px] flex-wrap items-center justify-center gap-1">
                      {mine && <span className="rounded-full bg-primary px-1.5 text-[10px] font-semibold text-primary-ink">you</span>}
                      {!c.boxOnline && <span title="Box offline" className="rounded-full bg-danger-soft px-1.5 text-[10px] font-semibold text-danger-strong">⚠ box</span>}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="my-2 h-6 rounded border border-dashed border-text-primary/30 text-center text-[11px] leading-6 text-text-muted">corridor</div>
            <div className="grid grid-cols-3 gap-2">
              <Spot label="Your locker" sub={`${balance(club, club.meId)} min`} on={!!sel({ k: "locker" })} onClick={() => open({ k: "locker" })} icon="🔐" />
              <Spot label="Notice board" sub={unread ? `${unread} new` : "nothing new"} badge={unread || undefined} on={!!sel({ k: "board" })} onClick={() => open({ k: "board" })} icon="📌" />
              <Spot label="The desk" sub={role === "admin" ? `${club.members.filter((m) => m.status === "pending").length} in the tray` : "ask the club"} badge={role === "admin" ? club.members.filter((m) => m.status === "pending").length || undefined : undefined} on={!!sel({ k: "desk" })} onClick={() => open({ k: "desk" })} icon="🛎️" />
            </div>
            <div className="mt-2 flex justify-between gap-2">
              {club.doors.map((d) => (
                <button key={d.id} type="button" aria-pressed={!!sel({ k: "door", id: d.id })} onClick={() => open({ k: "door", id: d.id })}
                  className={`flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-md border-2 text-sm font-semibold ${sel({ k: "door", id: d.id }) ? "ring-4 ring-primary/40" : ""} ${d.state === "shut" ? "border-danger-strong bg-danger-soft text-danger-strong" : "border-text-primary/60 bg-bg-surface text-text-primary"}`}>
                  <span aria-hidden="true">{d.state === "shut" ? "⛔" : "🚪"}</span>{d.name}
                </button>
              ))}
            </div>
          </div>
          {/* The clock. */}
          <div className="rounded-xl bg-bg-muted p-3">
            <div className="flex items-baseline justify-between gap-2">
              <label htmlFor="clubhouse-clock" className="text-sm font-semibold text-text-primary">Showing</label>
              <span className="font-display text-lg font-heading text-text-primary">{isNow ? "Right now" : `${dayWord(t, club.now)} ${hhmm(t)}`}</span>
            </div>
            <input id="clubhouse-clock" type="range" min={0} max={times.length - 1} value={idx} onChange={(e) => setIdx(Number(e.target.value))} className="mt-2 w-full accent-[rgb(var(--color-primary))]" aria-valuetext={isNow ? "Right now" : `${dayWord(t, club.now)} ${hhmm(t)}`} />
            <div className="mt-1 flex flex-wrap gap-1.5">
              {[["Now", 0], ["Tonight 18:00", times.findIndex((x) => x >= startOfDay(club.now) + 18 * 3_600_000)], ["Tomorrow 18:00", times.findIndex((x) => x >= startOfDay(club.now) + 42 * 3_600_000)]].filter(([, i]) => (i as number) >= 0).map(([l, i]) => (
                <button key={l as string} type="button" className={btn.chip} onClick={() => setIdx(i as number)}>{l}</button>
              ))}
            </div>
          </div>
        </div>
        <aside ref={panel} aria-label="What you tapped" className="border-t border-border bg-bg-app p-4 lg:border-l lg:border-t-0">
          <p role="status" aria-live="polite" className={`mb-2 min-h-[1.25rem] text-sm ${said ? (said.ok ? "text-success-strong" : "text-danger-strong") : ""}`}>{said?.text}</p>
          {!place && <Hint role={role} />}
          {place?.k === "court" && <CourtPanel key={`${place.id}-${t}`} club={club} role={role} courtId={place.id} t={t} isNow={isNow} doIt={doIt} />}
          {place?.k === "door" && <DoorPanel club={club} role={role} doorId={place.id} doIt={doIt} />}
          {place?.k === "locker" && <LockerPanel club={club} doIt={doIt} />}
          {place?.k === "board" && <BoardPanel club={club} role={role} doIt={doIt} />}
          {place?.k === "desk" && <DeskPanel club={club} role={role} doIt={doIt} />}
        </aside>
      </div>
    </div>
  );
}

function Spot({ label, sub, icon, on, onClick, badge }: { label: string; sub: string; icon: string; on: boolean; onClick: () => void; badge?: number }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={`relative flex min-h-[72px] flex-col items-center justify-center rounded-md border-2 border-text-primary/60 bg-bg-surface p-1 text-center ${on ? "ring-4 ring-primary/40" : ""}`}>
      <span aria-hidden="true" className="text-xl">{icon}</span>
      <span className="text-xs font-semibold text-text-primary">{label}</span>
      <span className="text-[11px] text-text-secondary">{sub}</span>
      {badge ? <span aria-hidden="true" className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-danger-solid px-1 text-[11px] font-bold text-danger-ink">{badge}</span> : null}
    </button>
  );
}

function Hint({ role }: { role: Role }) {
  return (
    <div className="space-y-2 text-sm text-text-secondary">
      <p className="font-display text-xl font-heading text-text-primary">Tap anything in the building.</p>
      <p>A court to book it, play on it or see who's on. Your locker for your minutes. The notice board for invites and results. The front door to get in.</p>
      {role === "admin" && <p>As an administrator: the desk holds applicants, members, money, the logbook and the rule book. Courts carry their lights and boards; doors can be shut.</p>}
      <p>Drag the clock to look at — and book — any time in the next few days.</p>
    </div>
  );
}

function H({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return <div className="mb-3"><h3 className="text-2xl text-text-primary">{children}</h3>{sub && <p className="text-sm text-text-secondary">{sub}</p>}</div>;
}

function CourtPanel({ club, role, courtId, t, isNow, doIt }: { club: Club; role: Role; courtId: number; t: number; isNow: boolean; doIt: (a: Action) => boolean }) {
  const court = club.courts.find((c) => c.id === courtId)!;
  const b = bookingAt(club, courtId, t);
  const slotStart = isNow ? daySlots(startOfDay(club.now)).find((s) => s <= club.now && club.now < s + 45 * 60_000) ?? t : t;
  const [slices, setSlices] = useState(1);
  const [withIds, setWith] = useState<string[]>([]);
  const [forId, setFor] = useState<string>("");
  const [reason, setReason] = useState("");
  const others = club.members.filter((m) => m.id !== club.meId && m.status === "active");
  const fault = club.faults.find((f) => f.courtId === courtId && !f.resolved);

  return (
    <div className="space-y-4">
      <H sub={isNow ? "Right now" : `${dayWord(t, club.now)} ${hhmm(t)}`}>{court.name}</H>
      {b ? <BookingBox club={club} role={role} b={b} reason={reason} setReason={setReason} doIt={doIt} /> : court.hidden ? (
        <p className="text-text-secondary">Closed for booking.</p>
      ) : (
        <div className="space-y-3 rounded-xl border border-border bg-bg-surface p-3">
          <p className="font-semibold text-text-primary">Free {isNow ? "now" : "then"} — book {hhmm(slotStart)}?</p>
          <div className="flex gap-2">{[1, 2].map((n) => <button key={n} type="button" aria-pressed={slices === n} className={`${btn.chip} ${slices === n ? "border-primary bg-accent-soft" : ""}`} onClick={() => setSlices(n)}>{n * 45} min</button>)}</div>
          {role === "admin" && (
            <label className="block text-sm text-text-secondary">For
              <select value={forId} onChange={(e) => setFor(e.target.value)} className="ml-2 min-h-[44px] rounded-lg border border-control bg-bg-surface px-2 text-text-primary">
                <option value="">me</option>
                {others.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </label>
          )}
          <div className="flex flex-wrap gap-1.5" aria-label="Playing with">
            {others.map((m) => { const on = withIds.includes(m.id); return <button key={m.id} type="button" aria-pressed={on} className={`${btn.chip} ${on ? "border-primary bg-accent-soft" : ""}`} onClick={() => setWith((w) => (on ? w.filter((x) => x !== m.id) : [...w, m.id]))}>{on ? "✓ " : "+ "}{firstName(club, m.id)}</button>; })}
          </div>
          <button type="button" className={btn.primary} disabled={!isFree(club, courtId, slotStart, slices)} onClick={() => doIt({ type: "book", courtId, start: slotStart, slices, partners: withIds, forId: forId || undefined })}>
            Book {court.name} · {slices * 45} minutes
          </button>
        </div>
      )}
      {role === "admin" && (
        <div className="space-y-2 rounded-xl border border-border bg-bg-surface p-3">
          <p className="text-sm font-semibold text-text-secondary">The court's box</p>
          <div className="flex flex-wrap items-center gap-2">
            {court.boxOnline ? <Pill tone="good">answering</Pill> : <Pill tone="bad">offline</Pill>}
            {court.lit ? <Pill tone="warn">lights on</Pill> : <Pill>lights off</Pill>}
          </div>
          {fault && <div className="flex flex-wrap items-center gap-2"><span className="flex-1 text-sm text-danger-strong">{fault.text} since {hhmm(fault.at)}</span><button type="button" className={btn.primary} onClick={() => doIt({ type: "resolve-fault", faultId: fault.id })}>Mark resolved</button></div>}
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btn.quiet} onClick={() => doIt({ type: "lights", courtId, on: !court.lit })}>Switch lights {court.lit ? "off" : "on"}</button>
            <button type="button" className={btn.quiet} onClick={() => doIt({ type: "hide-court", courtId, hidden: !court.hidden })}>{court.hidden ? "Open for booking" : "Hide from booking"}</button>
          </div>
        </div>
      )}
    </div>
  );
}

function BookingBox({ club, role, b, reason, setReason, doIt }: { club: Club; role: Role; b: Booking; reason: string; setReason: (s: string) => void; doIt: (a: Action) => boolean }) {
  const mine = b.organiserId === club.meId;
  const onIt = mine || b.partners.some((p) => p.memberId === club.meId && p.status === "accepted");
  const late = b.start - club.now < club.settings.lateWindowMinutes * 60_000;
  const back = b.slices * 45 - (late ? Math.floor((b.slices * 45 * club.settings.lateCancelPct) / 100) : 0);
  const near = b.start - club.settings.graceMinutes * 60_000 <= club.now && club.now < bookingEnd(b);
  return (
    <div className="space-y-3 rounded-xl border border-border bg-bg-surface p-3">
      <p className="text-text-primary"><strong>{hhmm(b.start)}–{hhmm(bookingEnd(b))}</strong> · {mine ? "your booking" : `${member(club, b.organiserId).name}'s booking`}{b.repeating ? ` · repeats ${b.repeating}` : ""}</p>
      <ul className="space-y-1">
        {[{ memberId: b.organiserId, status: "organiser" }, ...b.partners].map((p) => (
          <li key={p.memberId} className="flex items-center gap-2 text-sm text-text-primary"><Avatar name={member(club, p.memberId).name} size="sm" />{member(club, p.memberId).name}<span className="text-text-muted">{p.status}</span></li>
        ))}
      </ul>
      {b.status === "checked-in" && <Pill tone="good">Playing — lights were switched on {b.checkedInAt ? hhmm(b.checkedInAt) : ""}</Pill>}
      {onIt && b.status === "booked" && near && (
        <div className="rounded-lg bg-bg-muted p-3 text-center">
          <p className="text-xs text-text-secondary">Your code for the box</p>
          <p className="font-mono text-3xl tracking-[0.15em] text-text-primary">{club.code.slice(0, 3)} {club.code.slice(3)}</p>
          <button type="button" className={`${btn.primary} mt-2`} onClick={() => doIt({ type: "scan", bookingId: b.id })}>Scan it at the box</button>
        </div>
      )}
      {onIt && b.status === "booked" && !near && <p className="text-sm text-text-secondary">Your code appears here {club.settings.graceMinutes} minutes before the game.</p>}
      {mine && b.status === "booked" && <button type="button" className={btn.danger} onClick={() => doIt({ type: "cancel", bookingId: b.id })}>Cancel · {back} of {b.slices * 45} minutes back</button>}
      {role === "admin" && !mine && b.status === "booked" && (
        <div className="flex flex-wrap gap-2">
          <input aria-label="Reason for cancelling" placeholder="Reason (they're told)" value={reason} onChange={(e) => setReason(e.target.value)} className="min-h-[44px] min-w-0 flex-1 rounded-lg border border-control bg-bg-app px-2" />
          <button type="button" className={btn.danger} disabled={!reason.trim()} onClick={() => doIt({ type: "cancel", bookingId: b.id, reason })}>Cancel for the club</button>
        </div>
      )}
    </div>
  );
}

function DoorPanel({ club, role, doorId, doIt }: { club: Club; role: Role; doorId: string; doIt: (a: Action) => boolean }) {
  const d = club.doors.find((x) => x.id === doorId)!;
  return (
    <div className="space-y-3">
      <H sub={d.state === "shut" ? "Shut by the club" : "Open to members with their code"}>{d.name}</H>
      <button type="button" className={btn.primary} onClick={() => doIt({ type: "door", doorId })}>Open it with my code</button>
      {role === "admin" && (
        <>
          <button type="button" className={`${d.state === "shut" ? btn.quiet : btn.danger} ml-2`} onClick={() => doIt({ type: "door-state", doorId, state: d.state === "shut" ? "open" : "shut" })}>{d.state === "shut" ? "Reopen to members" : "Shut it"}</button>
          <p className="pt-2 text-sm font-semibold text-text-secondary">Came in through here</p>
          <ul className="space-y-1 text-sm text-text-primary">{club.doorLog.filter((e) => e.doorId === doorId).slice(0, 6).map((e, n) => <li key={n}>{hhmm(e.at)} · {member(club, e.memberId).name}</li>)}</ul>
        </>
      )}
    </div>
  );
}

function LockerPanel({ club, doIt }: { club: Club; doIt: (a: Action) => boolean }) {
  const games = myGames(club, club.meId);
  return (
    <div className="space-y-4">
      <H sub="Your minutes and your games">Your locker</H>
      <p className="font-display text-4xl font-heading text-text-primary">{balance(club, club.meId)} <span className="font-sans text-base font-normal text-text-secondary">minutes</span></p>
      <div className="space-y-2">{club.packages.filter((p) => !p.archived).map((p) => (
        <div key={p.id} className="flex items-center gap-2 rounded-lg border border-border bg-bg-surface p-2"><span className="flex-1 text-sm text-text-primary">{p.name} · {p.minutes} min</span><button type="button" className={btn.quiet} onClick={() => doIt({ type: "buy", packageId: p.id })}>Buy {rand(priceFor(club, club.meId, p))}</button></div>
      ))}</div>
      <div>
        <p className="text-sm font-semibold text-text-secondary">Coming up</p>
        <ul className="text-sm text-text-primary">{games.map((g) => <li key={g.id}>{courtName(club, g.courtId)} · {when(g.start, club.now)}</li>)}{!games.length && <li className="text-text-muted">Nothing booked.</li>}</ul>
      </div>
      <div>
        <p className="text-sm font-semibold text-text-secondary">Activity</p>
        <ul className="space-y-1 text-sm">{club.ledger.filter((e) => e.memberId === club.meId).slice(0, 6).map((e) => <li key={e.id} className="flex justify-between gap-2 text-text-primary"><span className="truncate">{e.reason}</span><span className="font-mono">{e.minutes > 0 ? "+" : ""}{e.minutes}</span></li>)}</ul>
      </div>
    </div>
  );
}

function BoardPanel({ club, role, doIt }: { club: Club; role: Role; doIt: (a: Action) => boolean }) {
  const [opp, setOpp] = useState("");
  const others = club.members.filter((m) => m.id !== club.meId && m.status === "active");
  const awaiting = club.results.filter((r) => r.status === "awaiting" && r.playerB === club.meId && r.enteredBy !== club.meId);
  return (
    <div className="space-y-4">
      <H sub="Invites, results and news">Notice board</H>
      {invitesFor(club, club.meId).map((b) => (
        <Note key={b.id}><p><strong>{firstName(club, b.organiserId)}</strong> invites you: {courtName(club, b.courtId)}, {when(b.start, club.now)}. Share {b.partners.find((p) => p.memberId === club.meId)!.shareMinutes} min.</p>
          <div className="mt-2 flex gap-2"><button type="button" className={btn.primary} onClick={() => doIt({ type: "answer-invite", bookingId: b.id, accept: true })}>Join</button><button type="button" className={btn.quiet} onClick={() => doIt({ type: "answer-invite", bookingId: b.id, accept: false })}>Can't make it</button></div></Note>
      ))}
      {awaiting.map((r) => (
        <Note key={r.id}><p>{firstName(club, r.playerA)} pinned <strong>{r.games[0]}–{r.games[1]}</strong> against you.</p>
          <div className="mt-2 flex gap-2"><button type="button" className={btn.primary} onClick={() => doIt({ type: "confirm-result", resultId: r.id, agree: true })}>Confirm</button><button type="button" className={btn.quiet} onClick={() => doIt({ type: "confirm-result", resultId: r.id, agree: false })}>Dispute</button></div></Note>
      ))}
      {role === "admin" && club.results.filter((r) => r.status === "disputed").map((r) => (
        <Note key={r.id} tone="warn"><p>Disputed: {member(club, r.playerA).name} v {member(club, r.playerB).name}, entered {r.games[0]}–{r.games[1]}.</p>
          <div className="mt-2 flex flex-wrap gap-2"><button type="button" className={btn.primary} onClick={() => doIt({ type: "decide-result", resultId: r.id, games: r.games })}>Stands</button><button type="button" className={btn.quiet} onClick={() => doIt({ type: "decide-result", resultId: r.id, games: [r.games[1], r.games[0]] })}>Make it {r.games[1]}–{r.games[0]}</button></div></Note>
      ))}
      {club.notices.filter((n) => n.memberId === club.meId).slice(0, 4).map((n) => <Note key={n.id} tone={n.read ? "muted" : undefined}>{n.text}</Note>)}
      <button type="button" className="text-sm font-semibold text-accent-strong underline" onClick={() => doIt({ type: "read-notices" })}>Mark all read</button>
      <div className="rounded-xl border border-dashed border-control p-3">
        <p className="text-sm font-semibold text-text-primary">Pin a result</p>
        <select aria-label="Opponent" value={opp} onChange={(e) => setOpp(e.target.value)} className="mt-2 min-h-[44px] w-full rounded-lg border border-control bg-bg-surface px-2 text-text-primary">
          <option value="">Who did you play?</option>
          {others.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
        <div className="mt-2 flex flex-wrap gap-1.5">{([[3, 0], [3, 1], [3, 2], [2, 3], [1, 3], [0, 3]] as [number, number][]).map((g) => <button key={g.join()} type="button" disabled={!opp} className={btn.chip} onClick={() => doIt({ type: "result", opponentId: opp, games: g })}>{g[0]}–{g[1]}</button>)}</div>
      </div>
    </div>
  );
}

function Note({ children, tone }: { children: ReactNode; tone?: "warn" | "muted" }) {
  return <div className={`rotate-[-0.4deg] rounded-md p-3 text-sm shadow-sm ${tone === "warn" ? "bg-warning-soft text-warning-strong" : tone === "muted" ? "bg-bg-muted text-text-secondary" : "bg-bg-surface text-text-primary"}`}>{children}</div>;
}

function DeskPanel({ club, role, doIt }: { club: Club; role: Role; doIt: (a: Action) => boolean }) {
  const [tab, setTab] = useState<"tray" | "members" | "logbook" | "rules">("tray");
  const [who, setWho] = useState<string>();
  const [reason, setReason] = useState("");
  const [mins, setMins] = useState(45);
  if (role !== "admin") {
    return (
      <div className="space-y-3 text-sm text-text-secondary">
        <H>The desk</H>
        <p>Members ask the desk how things work. Minutes are your money: a game costs exactly the minutes you play. Cancel and they come back — less {club.settings.lateCancelPct}% within {club.settings.lateWindowMinutes / 60} hours — and once the lights have been on, nothing comes back.</p>
        <p>Not a member yet? “Become a member” starts here, with a selfie and your membership number.</p>
      </div>
    );
  }
  const pending = club.members.filter((m) => m.status === "pending");
  const m = who ? member(club, who) : undefined;
  return (
    <div className="space-y-3">
      <H>The desk</H>
      <div role="tablist" className="flex flex-wrap gap-1">
        {([["tray", `In-tray${pending.length ? ` (${pending.length})` : ""}`], ["members", "Member book"], ["logbook", "Logbook"], ["rules", "Rule book"]] as const).map(([k, l]) => (
          <button key={k} role="tab" type="button" aria-selected={tab === k} className={`min-h-[40px] rounded-lg px-3 text-sm font-semibold ${tab === k ? "bg-primary text-primary-ink" : "text-text-primary hover:bg-bg-muted"}`} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>
      {tab === "tray" && (pending.length ? pending.map((p) => (
        <div key={p.id} className="space-y-2 rounded-xl border border-border bg-bg-surface p-3">
          <div className="flex items-center gap-3"><Avatar name={p.name} /><div><p className="font-semibold text-text-primary">{p.name}</p><p className="text-xs text-text-secondary">{p.membershipNo}</p></div></div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btn.primary} onClick={() => doIt({ type: "approve", memberId: p.id })}>Approve</button>
            <input aria-label={`Reason for turning down ${p.name}`} placeholder="Reason" value={reason} onChange={(e) => setReason(e.target.value)} className="min-h-[44px] min-w-0 flex-1 rounded-lg border border-control bg-bg-app px-2" />
            <button type="button" className={btn.danger} onClick={() => doIt({ type: "reject", memberId: p.id, reason })}>Turn down</button>
          </div>
        </div>
      )) : <p className="text-sm text-text-secondary">The in-tray is empty.</p>)}
      {tab === "members" && (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-1.5">{club.members.filter((x) => x.status !== "pending" && x.status !== "rejected").map((x) => <button key={x.id} type="button" aria-pressed={who === x.id} className={`${btn.chip} ${who === x.id ? "border-primary bg-accent-soft" : ""}`} onClick={() => setWho(x.id)}>{x.name}</button>)}</div>
          {m && (
            <div className="space-y-3 rounded-xl border border-border bg-bg-surface p-3">
              <div className="flex items-center gap-3"><Avatar name={m.name} /><div className="flex-1"><p className="font-semibold text-text-primary">{m.name}</p><p className="text-xs text-text-secondary">{m.membershipNo} · {balance(club, m.id)} minutes</p></div><Pill tone={m.status === "active" ? "good" : "bad"}>{m.status}</Pill></div>
              <div className="flex flex-wrap gap-1.5">{club.groups.map((g) => { const on = m.groups.includes(g.id); return <button key={g.id} type="button" aria-pressed={on} className={`${btn.chip} ${on ? "border-primary bg-accent-soft" : ""}`} onClick={() => doIt({ type: "group", memberId: m.id, groupId: g.id, inGroup: !on })}>{on ? "✓ " : ""}{g.name} · {g.discountPct}%{g.peak ? " · peak" : ""}</button>; })}</div>
              <div className="flex flex-wrap gap-2">{club.packages.map((p) => <button key={p.id} type="button" className={btn.quiet} onClick={() => doIt({ type: "buy", packageId: p.id, forId: m.id })}>Sell {p.name} {rand(priceFor(club, m.id, p))}</button>)}</div>
              <div className="flex flex-wrap items-center gap-2">
                <input aria-label="Minutes" type="number" step={1} value={mins} onChange={(e) => setMins(Math.trunc(Number(e.target.value)))} className="min-h-[44px] w-20 rounded-lg border border-control bg-bg-app px-2" />
                <input aria-label="Reason" placeholder="Reason" value={reason} onChange={(e) => setReason(e.target.value)} className="min-h-[44px] min-w-0 flex-1 rounded-lg border border-control bg-bg-app px-2" />
                <button type="button" className={btn.quiet} onClick={() => doIt({ type: "adjust", memberId: m.id, minutes: mins, reason })}>{mins < 0 ? "Take back" : "Give"}</button>
              </div>
              <div className="flex flex-wrap gap-2">
                {m.status === "active" ? <button type="button" className={btn.danger} onClick={() => doIt({ type: "suspend", memberId: m.id, reason })}>Suspend (uses the reason)</button> : <button type="button" className={btn.primary} onClick={() => doIt({ type: "reactivate", memberId: m.id })}>Reactivate</button>}
                <button type="button" className={btn.quiet} onClick={() => doIt({ type: "make-admin", memberId: m.id, admin: !m.admin })}>{m.admin ? "Remove admin" : "Make admin"}</button>
              </div>
            </div>
          )}
        </div>
      )}
      {tab === "logbook" && <ul className="space-y-1 text-sm text-text-primary">{club.changes.slice(0, 10).map((c) => <li key={c.id}><span className="text-text-muted">{hhmm(c.at)} {firstName(club, c.actorId)}:</span> {c.text}</li>)}</ul>}
      {tab === "rules" && (
        <div className="space-y-2">
          {(Object.keys(SETTING_WORDS) as (keyof Settings)[]).map((k) => (
            <div key={k} className="flex items-center gap-2 text-sm text-text-primary">
              <span className="flex-1">{SETTING_WORDS[k]}</span>
              <button type="button" aria-label={`Lower ${SETTING_WORDS[k]}`} className="h-9 w-9 rounded-lg border border-control" onClick={() => doIt({ type: "setting", key: k, value: Math.max(0, club.settings[k] - (k === "lateWindowMinutes" ? 30 : k === "lateCancelPct" ? 5 : 1)) })}>−</button>
              <strong className="w-10 text-center">{club.settings[k]}</strong>
              <button type="button" aria-label={`Raise ${SETTING_WORDS[k]}`} className="h-9 w-9 rounded-lg border border-control" onClick={() => doIt({ type: "setting", key: k, value: club.settings[k] + (k === "lateWindowMinutes" ? 30 : k === "lateCancelPct" ? 5 : 1) })}>+</button>
            </div>
          ))}
          <p className="text-xs text-text-secondary">Also in the rule book in the product: transactions and reports, new boards and the device key, and sending the club's events to other systems.</p>
        </div>
      )}
    </div>
  );
}
