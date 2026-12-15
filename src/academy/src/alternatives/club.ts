/**
 * One pretend club that every alternative interface drives.
 *
 * The alternatives are three different faces on the SAME capabilities, so they share one model and
 * one set of actions: whatever a concept can do, it does by dispatching an `Action` here, and the
 * product's rules that matter to a member (whole minutes, charge at booking, a refund less the late
 * penalty, nothing back once the lights have been on, a refusal said in words) hold the same in all
 * of them. Nothing here talks to a server: it is a prototype, drawn relative to "now" so it always
 * looks like tonight.
 */

export type Role = "player" | "admin";

export const SLICE_MINUTES = 45;
export const OPEN_HOUR = 6;
export const CLOSE_HOUR = 22;

export interface Member {
  id: string;
  name: string;
  status: "active" | "pending" | "suspended" | "rejected";
  groups: string[];
  membershipNo: string;
  admin?: boolean;
  appliedAt?: number;
  reason?: string;
}

export interface Court { id: number; name: string; hidden: boolean; lit: boolean; boxOnline: boolean }

export interface Partner { memberId: string; status: "invited" | "accepted" | "declined"; shareMinutes: number }

export interface Booking {
  id: string;
  courtId: number;
  start: number; // epoch ms
  slices: number;
  organiserId: string;
  partners: Partner[];
  status: "booked" | "cancelled" | "checked-in";
  checkedInAt?: number;
  repeating?: string;
}

export interface LedgerEntry { id: string; memberId: string; at: number; minutes: number; reason: string; bookingId?: string }

export interface Package { id: string; name: string; minutes: number; priceZar: number; archived?: boolean }

export interface Door { id: string; name: string; state: "open" | "shut" }
export interface DoorEntry { at: number; memberId: string; doorId: string }

export interface Fault { id: string; courtId: number; text: string; at: number; resolved: boolean }

export interface Result {
  id: string;
  playerA: string;
  playerB: string;
  games: [number, number];
  enteredBy: string;
  status: "awaiting" | "confirmed" | "disputed";
  at: number;
}

export interface Notice { id: string; memberId: string; at: number; text: string; read: boolean }

export interface ChangeRow { id: string; at: number; actorId: string; text: string }

export interface Group { id: string; name: string; discountPct: number; peak: boolean; dailyCapSlices: number }

export interface Settings { lateCancelPct: number; lateWindowMinutes: number; horizonDays: number; graceMinutes: number }

export interface Club {
  name: string;
  now: number;
  meId: string;
  members: Member[];
  groups: Group[];
  courts: Court[];
  bookings: Booking[];
  ledger: LedgerEntry[];
  packages: Package[];
  doors: Door[];
  doorLog: DoorEntry[];
  faults: Fault[];
  results: Result[];
  notices: Notice[];
  changes: ChangeRow[];
  settings: Settings;
  code: string;
  seq: number;
}

/** A refusal, in the words the member is shown. Every action either changes the club or says why not. */
export type Outcome = { ok: true; club: Club; said: string } | { ok: false; club: Club; said: string };

const MIN = 60_000;

/** The start of the slot a time falls in, and the club's slots for one day. */
export function daySlots(day: number): number[] {
  const d = new Date(day);
  d.setHours(OPEN_HOUR, 0, 0, 0);
  const out: number[] = [];
  const close = new Date(day);
  close.setHours(CLOSE_HOUR, 0, 0, 0);
  for (let t = d.getTime(); t + SLICE_MINUTES * MIN <= close.getTime(); t += SLICE_MINUTES * MIN) out.push(t);
  return out;
}

export function startOfDay(t: number): number {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function balance(club: Club, memberId: string): number {
  return club.ledger.filter((e) => e.memberId === memberId).reduce((s, e) => s + e.minutes, 0);
}

export function member(club: Club, id: string): Member {
  return club.members.find((m) => m.id === id) ?? { id, name: "Someone", status: "active", groups: [], membershipNo: "?" };
}

export function firstName(club: Club, id: string): string {
  return member(club, id).name.split(" ")[0];
}

export function initials(name: string): string {
  return name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
}

export function bookingEnd(b: Booking): number {
  return b.start + b.slices * SLICE_MINUTES * MIN;
}

export function bookingMinutes(b: Booking): number {
  return b.slices * SLICE_MINUTES;
}

/** Live bookings (not cancelled) covering a moment on a court. */
export function bookingAt(club: Club, courtId: number, t: number): Booking | undefined {
  return club.bookings.find((b) => b.status !== "cancelled" && b.courtId === courtId && b.start <= t && t < bookingEnd(b));
}

export function isFree(club: Club, courtId: number, start: number, slices: number): boolean {
  const end = start + slices * SLICE_MINUTES * MIN;
  return !club.bookings.some((b) => b.status !== "cancelled" && b.courtId === courtId && b.start < end && start < bookingEnd(b));
}

/** Free slots from a moment on, earliest first, across open courts. */
export function freeSlots(club: Club, from: number, opts: { day?: number; slices?: number; limit?: number } = {}): { courtId: number; start: number }[] {
  const slices = opts.slices ?? 1;
  const days = opts.day !== undefined ? [startOfDay(opts.day)] : [0, 1, 2].map((i) => startOfDay(club.now) + i * 86_400_000);
  const out: { courtId: number; start: number }[] = [];
  for (const day of days) {
    for (const t of daySlots(day)) {
      if (t < from) continue;
      for (const c of club.courts) {
        if (c.hidden) continue;
        if (isFree(club, c.id, t, slices)) out.push({ courtId: c.id, start: t });
      }
    }
  }
  return out.slice(0, opts.limit ?? 999);
}

/** The bookings a member is on (organising or an accepted partner), upcoming first. */
export function myGames(club: Club, memberId: string, includePast = false): Booking[] {
  return club.bookings
    .filter((b) => b.status !== "cancelled" && (b.organiserId === memberId || b.partners.some((p) => p.memberId === memberId && p.status === "accepted")))
    .filter((b) => includePast || bookingEnd(b) > club.now)
    .sort((a, b) => a.start - b.start);
}

export function invitesFor(club: Club, memberId: string): Booking[] {
  return club.bookings.filter((b) => b.status === "booked" && bookingEnd(b) > club.now && b.partners.some((p) => p.memberId === memberId && p.status === "invited"));
}

export function courtName(club: Club, id: number): string {
  return club.courts.find((c) => c.id === id)?.name ?? `Court ${id}`;
}

export function when(t: number, now: number): string {
  const day = startOfDay(t);
  const today = startOfDay(now);
  const time = new Date(t).toLocaleTimeString("en-ZA", { hour: "2-digit", minute: "2-digit", hour12: false });
  if (day === today) return `today ${time}`;
  if (day === today + 86_400_000) return `tomorrow ${time}`;
  if (day === today - 86_400_000) return `yesterday ${time}`;
  return `${new Date(t).toLocaleDateString("en-ZA", { weekday: "long" })} ${time}`;
}

export function rand(n: number): string {
  return `R${n.toFixed(2)}`;
}

/** The member's best discount: the lowest among the groups that set one (the product's rule). */
export function discountFor(club: Club, memberId: string): number {
  const ds = member(club, memberId).groups.map((g) => club.groups.find((x) => x.id === g)).filter((g): g is Group => !!g && g.discountPct > 0).map((g) => g.discountPct);
  return ds.length ? Math.min(...ds) : 0;
}

export function priceFor(club: Club, memberId: string, pkg: Package): number {
  return Math.round(pkg.priceZar * (100 - discountFor(club, memberId))) / 100;
}

// ---------------------------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------------------------

export type Action =
  | { type: "book"; courtId: number; start: number; slices: number; partners?: string[]; forId?: string; repeating?: string }
  | { type: "cancel"; bookingId: string; reason?: string }
  | { type: "buy"; packageId: string; forId?: string }
  | { type: "adjust"; memberId: string; minutes: number; reason: string }
  | { type: "scan"; bookingId?: string; courtId?: number }
  | { type: "door"; doorId: string }
  | { type: "door-state"; doorId: string; state: "open" | "shut" }
  | { type: "answer-invite"; bookingId: string; accept: boolean }
  | { type: "invite"; bookingId: string; memberId: string }
  | { type: "approve"; memberId: string }
  | { type: "reject"; memberId: string; reason: string }
  | { type: "suspend"; memberId: string; reason: string }
  | { type: "reactivate"; memberId: string }
  | { type: "make-admin"; memberId: string; admin: boolean }
  | { type: "group"; memberId: string; groupId: string; inGroup: boolean }
  | { type: "lights"; courtId: number; on: boolean }
  | { type: "hide-court"; courtId: number; hidden: boolean }
  | { type: "resolve-fault"; faultId: string }
  | { type: "result"; opponentId: string; games: [number, number] }
  | { type: "confirm-result"; resultId: string; agree: boolean }
  | { type: "decide-result"; resultId: string; games: [number, number] }
  | { type: "read-notices" }
  | { type: "setting"; key: keyof Settings; value: number }
  | { type: "rotate-code" }
  | { type: "time"; to: number };

function next(club: Club, prefix: string): [string, Club] {
  return [`${prefix}${club.seq + 1}`, { ...club, seq: club.seq + 1 }];
}

function record(club: Club, text: string): Club {
  const [id, c] = next(club, "c");
  return { ...c, changes: [{ id, at: c.now, actorId: c.meId, text }, ...c.changes] };
}

function notify(club: Club, memberId: string, text: string): Club {
  const [id, c] = next(club, "n");
  return { ...c, notices: [{ id, memberId, at: c.now, text, read: false }, ...c.notices] };
}

function post(club: Club, memberId: string, minutes: number, reason: string, bookingId?: string): Club {
  const [id, c] = next(club, "l");
  return { ...c, ledger: [{ id, memberId, at: c.now, minutes, reason, bookingId }, ...c.ledger] };
}

const no = (club: Club, said: string): Outcome => ({ ok: false, club, said });
const yes = (club: Club, said: string): Outcome => ({ ok: true, club, said });

export function act(club: Club, a: Action): Outcome {
  switch (a.type) {
    case "book": {
      const payer = a.forId ?? club.meId;
      const court = club.courts.find((c) => c.id === a.courtId);
      if (!court || court.hidden) return no(club, "That court isn't open for booking.");
      if (a.start < club.now - SLICE_MINUTES * MIN) return no(club, "That time has already gone.");
      if (a.start > club.now + club.settings.horizonDays * 86_400_000) return no(club, `You can book up to ${club.settings.horizonDays} days ahead.`);
      if (!isFree(club, a.courtId, a.start, a.slices)) return no(club, `${court.name} is taken then. Try another court or time.`);
      const cost = a.slices * SLICE_MINUTES;
      const have = balance(club, payer);
      if (have < cost) return no(club, `That game is ${cost} minutes and ${payer === club.meId ? "you have" : `${firstName(club, payer)} has`} ${have}. Top up first.`);
      const [id, c0] = next(club, "b");
      const partners = (a.partners ?? []).map((memberId) => ({ memberId, status: "invited" as const, shareMinutes: Math.floor(cost / ((a.partners?.length ?? 0) + 1)) }));
      let c: Club = { ...c0, bookings: [...c0.bookings, { id, courtId: a.courtId, start: a.start, slices: a.slices, organiserId: payer, partners, status: "booked", repeating: a.repeating }] };
      c = post(c, payer, -cost, `Booked ${court.name}, ${when(a.start, c.now)}`, id);
      for (const p of partners) c = notify(c, p.memberId, `${firstName(c, payer)} invited you to ${court.name}, ${when(a.start, c.now)}.`);
      if (a.forId) c = record(c, `Booked ${court.name} ${when(a.start, c.now)} for ${member(c, a.forId).name}${a.repeating ? `, repeating ${a.repeating}` : ""}`);
      return yes(c, `Booked ${court.name}, ${when(a.start, c.now)} for ${cost} minutes. ${payer === club.meId ? "You have" : `${firstName(c, payer)} has`} ${balance(c, payer)} minutes left.`);
    }
    case "cancel": {
      const b = club.bookings.find((x) => x.id === a.bookingId);
      if (!b || b.status === "cancelled") return no(club, "That booking is already cancelled.");
      if (b.status === "checked-in") return no(club, "The lights have been on for that game, so there's nothing to give back.");
      const charged = bookingMinutes(b);
      const late = b.start - club.now < club.settings.lateWindowMinutes * MIN;
      const penalty = late ? Math.floor((charged * club.settings.lateCancelPct) / 100) : 0;
      let c: Club = { ...club, bookings: club.bookings.map((x) => (x.id === b.id ? { ...x, status: "cancelled" as const } : x)) };
      c = post(c, b.organiserId, charged, `Refund: ${courtName(c, b.courtId)}, ${when(b.start, c.now)}`, b.id);
      if (penalty) c = post(c, b.organiserId, -penalty, `Late cancellation (${c.settings.lateCancelPct}%)`, b.id);
      if (a.reason) {
        c = record(c, `Cancelled ${courtName(c, b.courtId)} ${when(b.start, c.now)} for ${member(c, b.organiserId).name}: ${a.reason}`);
        c = notify(c, b.organiserId, `The club cancelled your game on ${courtName(c, b.courtId)}, ${when(b.start, c.now)}: ${a.reason}`);
      }
      return yes(c, penalty ? `Cancelled. ${charged - penalty} minutes back — ${penalty} kept because it was within ${c.settings.lateWindowMinutes / 60} hours.` : `Cancelled, and all ${charged} minutes are back.`);
    }
    case "buy": {
      const who = a.forId ?? club.meId;
      const pkg = club.packages.find((p) => p.id === a.packageId && !p.archived);
      if (!pkg) return no(club, "That package isn't on the shelf any more.");
      const price = priceFor(club, who, pkg);
      let c = post(club, who, pkg.minutes, `${pkg.name} (${rand(price)})`);
      if (a.forId) c = record(c, `Sold ${pkg.name} to ${member(c, who).name} at the desk for ${rand(price)}`);
      return yes(c, `${pkg.minutes} minutes added${a.forId ? ` for ${firstName(c, who)}` : ""} — paid ${rand(price)}. Balance ${balance(c, who)} minutes.`);
    }
    case "adjust": {
      if (!Number.isInteger(a.minutes) || a.minutes === 0) return no(club, "Give a whole number of minutes.");
      if (!a.reason.trim()) return no(club, "Say why, so the member and the record know.");
      let c = post(club, a.memberId, a.minutes, `By the club: ${a.reason}`);
      c = record(c, `${a.minutes > 0 ? "Gave" : "Took back"} ${Math.abs(a.minutes)} minutes ${a.minutes > 0 ? "to" : "from"} ${member(c, a.memberId).name}: ${a.reason}`);
      c = notify(c, a.memberId, `The club ${a.minutes > 0 ? "added" : "took back"} ${Math.abs(a.minutes)} minutes: ${a.reason}`);
      return yes(c, `Done. ${member(c, a.memberId).name} now has ${balance(c, a.memberId)} minutes.`);
    }
    case "scan": {
      const mine = myGames(club, club.meId).find((b) => (a.bookingId ? b.id === a.bookingId : a.courtId === undefined || b.courtId === a.courtId) && b.start - club.settings.graceMinutes * MIN <= club.now && club.now < bookingEnd(b));
      if (!mine) return no(club, "No game of yours on that court right now — the box would say so and keep the lights off.");
      const c: Club = {
        ...club,
        bookings: club.bookings.map((x) => (x.id === mine.id ? { ...x, status: "checked-in" as const, checkedInAt: club.now } : x)),
        courts: club.courts.map((x) => (x.id === mine.courtId ? { ...x, lit: true } : x)),
      };
      return yes(c, `Welcome, ${firstName(c, c.meId)}. ${courtName(c, mine.courtId)} lights are on until ${new Date(bookingEnd(mine)).toLocaleTimeString("en-ZA", { hour: "2-digit", minute: "2-digit", hour12: false })}.`);
    }
    case "door": {
      const door = club.doors.find((d) => d.id === a.doorId);
      if (!door) return no(club, "No such door.");
      if (door.state === "shut") return no(club, `${door.name} is shut by the club right now.`);
      if (member(club, club.meId).status !== "active") return no(club, "Only active members can open the door.");
      return yes({ ...club, doorLog: [{ at: club.now, memberId: club.meId, doorId: door.id }, ...club.doorLog] }, `${door.name} unlocked. Come in.`);
    }
    case "door-state": {
      const c = record({ ...club, doors: club.doors.map((d) => (d.id === a.doorId ? { ...d, state: a.state } : d)) }, `${a.state === "shut" ? "Shut" : "Reopened"} ${club.doors.find((d) => d.id === a.doorId)?.name}`);
      return yes(c, `${c.doors.find((d) => d.id === a.doorId)?.name} is ${a.state === "shut" ? "shut — no code opens it" : "open to members again"}.`);
    }
    case "answer-invite": {
      const b = club.bookings.find((x) => x.id === a.bookingId);
      const p = b?.partners.find((x) => x.memberId === club.meId);
      if (!b || !p || p.status !== "invited") return no(club, "That invite has already been answered.");
      if (a.accept && balance(club, club.meId) < p.shareMinutes) return no(club, `Your share is ${p.shareMinutes} minutes and you have ${balance(club, club.meId)}. Top up first.`);
      let c: Club = { ...club, bookings: club.bookings.map((x) => (x.id === b.id ? { ...x, partners: x.partners.map((y) => (y.memberId === club.meId ? { ...y, status: a.accept ? "accepted" as const : "declined" as const } : y)) } : x)) };
      if (a.accept) {
        c = post(c, c.meId, -p.shareMinutes, `Your share: ${courtName(c, b.courtId)}, ${when(b.start, c.now)}`, b.id);
        c = post(c, b.organiserId, p.shareMinutes, `${firstName(c, c.meId)} paid their share`, b.id);
      }
      c = notify(c, b.organiserId, `${firstName(c, c.meId)} ${a.accept ? "is in" : "can't make it"} for ${when(b.start, c.now)}.`);
      return yes(c, a.accept ? `You're in. ${p.shareMinutes} minutes paid as your share.` : `Declined. ${firstName(c, b.organiserId)} has been told.`);
    }
    case "invite": {
      const b = club.bookings.find((x) => x.id === a.bookingId);
      if (!b || b.organiserId !== club.meId) return no(club, "Only the organiser can invite.");
      if (b.partners.some((p) => p.memberId === a.memberId)) return no(club, `${firstName(club, a.memberId)} is already on it.`);
      const n = b.partners.length + 2;
      const share = Math.floor(bookingMinutes(b) / n);
      let c: Club = { ...club, bookings: club.bookings.map((x) => (x.id === b.id ? { ...x, partners: [...x.partners.map((p) => ({ ...p, shareMinutes: share })), { memberId: a.memberId, status: "invited" as const, shareMinutes: share }] } : x)) };
      c = notify(c, a.memberId, `${firstName(c, c.meId)} invited you to ${courtName(c, b.courtId)}, ${when(b.start, c.now)}.`);
      return yes(c, `Invited ${firstName(c, a.memberId)}. When they accept, they pay ${share} minutes and you get them back.`);
    }
    case "approve": {
      const m = member(club, a.memberId);
      if (m.status !== "pending") return no(club, `${m.name} isn't waiting for a decision.`);
      let c: Club = { ...club, members: club.members.map((x) => (x.id === m.id ? { ...x, status: "active" as const } : x)) };
      c = record(c, `Approved ${m.name}`);
      return yes(c, `${m.name} is in. A welcome email with a sign-in link is on its way.`);
    }
    case "reject": {
      const m = member(club, a.memberId);
      if (!a.reason.trim()) return no(club, "Give a reason — it goes in the email.");
      let c: Club = { ...club, members: club.members.map((x) => (x.id === m.id ? { ...x, status: "rejected" as const, reason: a.reason } : x)) };
      c = record(c, `Turned down ${m.name}: ${a.reason}`);
      return yes(c, `Turned down. ${m.name} gets an email with your reason.`);
    }
    case "suspend": {
      if (!a.reason.trim()) return no(club, "Give a reason for the suspension.");
      const m = member(club, a.memberId);
      const c = record({ ...club, members: club.members.map((x) => (x.id === m.id ? { ...x, status: "suspended" as const, reason: a.reason } : x)) }, `Suspended ${m.name}: ${a.reason}`);
      return yes(c, `${m.name} is suspended and signed out everywhere.`);
    }
    case "reactivate": {
      const m = member(club, a.memberId);
      const c = record({ ...club, members: club.members.map((x) => (x.id === m.id ? { ...x, status: "active" as const, reason: undefined } : x)) }, `Reactivated ${m.name}`);
      return yes(c, `${m.name} is active again.`);
    }
    case "make-admin": {
      const m = member(club, a.memberId);
      const c = record({ ...club, members: club.members.map((x) => (x.id === m.id ? { ...x, admin: a.admin } : x)) }, `${a.admin ? "Made" : "Removed"} ${m.name} ${a.admin ? "an administrator" : "as administrator"}`);
      return yes(c, `${m.name} ${a.admin ? "can now run the club" : "is no longer an administrator"}.`);
    }
    case "group": {
      const m = member(club, a.memberId);
      const g = club.groups.find((x) => x.id === a.groupId);
      if (!g) return no(club, "No such group.");
      const groups = a.inGroup ? [...new Set([...m.groups, g.id])] : m.groups.filter((x) => x !== g.id);
      const c = record({ ...club, members: club.members.map((x) => (x.id === m.id ? { ...x, groups } : x)) }, `${a.inGroup ? "Added" : "Removed"} ${m.name} ${a.inGroup ? "to" : "from"} ${g.name}`);
      return yes(c, `${m.name} is ${a.inGroup ? "now in" : "out of"} ${g.name}.`);
    }
    case "lights": {
      const court = club.courts.find((x) => x.id === a.courtId);
      if (!court) return no(club, "No such court.");
      if (!court.boxOnline) return no(club, `${court.name}'s box is offline, so it can't hear you. Check its power and network.`);
      const c = record({ ...club, courts: club.courts.map((x) => (x.id === a.courtId ? { ...x, lit: a.on } : x)) }, `Switched ${court.name} lights ${a.on ? "on" : "off"}`);
      return yes(c, `${court.name} lights ${a.on ? "on" : "off"}.`);
    }
    case "hide-court": {
      const court = club.courts.find((x) => x.id === a.courtId);
      const c = record({ ...club, courts: club.courts.map((x) => (x.id === a.courtId ? { ...x, hidden: a.hidden } : x)) }, `${a.hidden ? "Hid" : "Reopened"} ${court?.name}`);
      return yes(c, `${court?.name} is ${a.hidden ? "hidden from booking" : "open for booking again"}.`);
    }
    case "resolve-fault": {
      const f = club.faults.find((x) => x.id === a.faultId);
      if (!f || f.resolved) return no(club, "Already resolved.");
      const c = record({ ...club, faults: club.faults.map((x) => (x.id === f.id ? { ...x, resolved: true } : x)), courts: club.courts.map((x) => (x.id === f.courtId ? { ...x, boxOnline: true } : x)) }, `Resolved: ${f.text}`);
      return yes(c, `Marked resolved. ${courtName(c, f.courtId)}'s box is back.`);
    }
    case "result": {
      const [a1, b1] = a.games;
      if (a1 === b1 || Math.max(a1, b1) !== 3 || Math.min(a1, b1) < 0) return no(club, "A squash match is best of five: the winner has 3 games.");
      const [id, c0] = next(club, "r");
      let c: Club = { ...c0, results: [{ id, playerA: c0.meId, playerB: a.opponentId, games: a.games, enteredBy: c0.meId, status: "awaiting", at: c0.now }, ...c0.results] };
      c = notify(c, a.opponentId, `${firstName(c, c.meId)} recorded ${a1}–${b1}. Confirm or dispute it.`);
      return yes(c, `Recorded ${a1}–${b1} against ${firstName(c, a.opponentId)}. It counts once they confirm.`);
    }
    case "confirm-result": {
      const r = club.results.find((x) => x.id === a.resultId);
      if (!r || r.status !== "awaiting") return no(club, "That result has already been settled.");
      const c = { ...club, results: club.results.map((x) => (x.id === r.id ? { ...x, status: a.agree ? "confirmed" as const : "disputed" as const } : x)) };
      return yes(c, a.agree ? "Confirmed. It's on both your records." : "Disputed. An administrator will decide it.");
    }
    case "decide-result": {
      const r = club.results.find((x) => x.id === a.resultId);
      if (!r || r.status !== "disputed") return no(club, "That result isn't disputed.");
      const c = record({ ...club, results: club.results.map((x) => (x.id === r.id ? { ...x, games: a.games, status: "confirmed" as const } : x)) }, `Decided ${member(club, r.playerA).name} v ${member(club, r.playerB).name}: ${a.games[0]}–${a.games[1]}`);
      return yes(c, `Decided as ${a.games[0]}–${a.games[1]}. Both players are told.`);
    }
    case "read-notices":
      return yes({ ...club, notices: club.notices.map((n) => (n.memberId === club.meId ? { ...n, read: true } : n)) }, "All read.");
    case "setting": {
      if (!Number.isInteger(a.value) || a.value < 0) return no(club, "Use a whole number, zero or more.");
      const c = record({ ...club, settings: { ...club.settings, [a.key]: a.value } }, `Changed ${SETTING_WORDS[a.key]} from ${club.settings[a.key]} to ${a.value}`);
      return yes(c, `${SETTING_WORDS[a.key][0].toUpperCase()}${SETTING_WORDS[a.key].slice(1)} is now ${a.value}.`);
    }
    case "time": {
      // The prototype's clock: jump to a moment (say, your game) to try what happens there.
      return yes({ ...club, now: a.to }, `It's now ${when(a.to, a.to)}.`);
    }
    case "rotate-code": {
      const code = String((Number(club.code) * 7 + 3913) % 900000 + 100000);
      return yes({ ...club, code }, "New code ready.");
    }
  }
}

export const SETTING_WORDS: Record<keyof Settings, string> = {
  lateCancelPct: "the late-cancellation penalty (%)",
  lateWindowMinutes: "the late-cancellation window (minutes)",
  horizonDays: "how far ahead members can book (days)",
  graceMinutes: "the check-in grace (minutes)",
};

// ---------------------------------------------------------------------------------------------
// The seed — tonight at a three-court club
// ---------------------------------------------------------------------------------------------

export function seed(now: number = Date.now()): Club {
  const today = startOfDay(now);
  const slotNow = daySlots(today).find((t) => t <= now && now < t + SLICE_MINUTES * MIN);
  const nextSlot = daySlots(today).find((t) => t > now) ?? daySlots(today + 86_400_000)[16];
  const at = (dayOffset: number, h: number, m = 0) => {
    const d = new Date(today + dayOffset * 86_400_000);
    d.setHours(h, m, 0, 0);
    return d.getTime();
  };
  const members: Member[] = [
    { id: "me", name: "Thandi Mokoena", status: "active", groups: ["league"], membershipNo: "CR-0412" },
    { id: "sam", name: "Sam Pillay", status: "active", groups: ["league"], membershipNo: "CR-0233" },
    { id: "jo", name: "Johan de Wet", status: "active", groups: ["senior"], membershipNo: "CR-0108" },
    { id: "aisha", name: "Aisha Khan", status: "active", groups: [], membershipNo: "CR-0517" },
    { id: "pieter", name: "Pieter Botha", status: "suspended", groups: [], membershipNo: "CR-0099", reason: "Unpaid locker fees" },
    { id: "lerato", name: "Lerato Dlamini", status: "pending", groups: [], membershipNo: "CR-0601", appliedAt: now - 5 * 3_600_000 },
    { id: "mike", name: "Mike Naidoo", status: "pending", groups: [], membershipNo: "CR-0602", appliedAt: now - 26 * 3_600_000 },
  ];
  const ledger: LedgerEntry[] = [
    { id: "s1", memberId: "me", at: now - 9 * 86_400_000, minutes: 300, reason: "10-game pack (R450.00)" },
    { id: "s2", memberId: "me", at: now - 3 * 86_400_000, minutes: -45, reason: "Booked Court 1" },
    { id: "s3", memberId: "sam", at: now - 8 * 86_400_000, minutes: 600, reason: "20-game pack (R800.00)" },
    { id: "s4", memberId: "jo", at: now - 20 * 86_400_000, minutes: 180, reason: "By the club: league prize" },
    { id: "s5", memberId: "aisha", at: now - 2 * 86_400_000, minutes: 90, reason: "Single game x2 (R120.00)" },
  ];
  const bookings: Booking[] = [];
  // Your game later today (or tomorrow evening if it is late already), with Sam accepted.
  const myStart = nextSlot + SLICE_MINUTES * MIN;
  bookings.push({ id: "b-mine", courtId: 2, start: myStart, slices: 1, organiserId: "me", partners: [{ memberId: "sam", status: "accepted", shareMinutes: 22 }], status: "booked" });
  ledger.push({ id: "s6", memberId: "me", at: now - 86_400_000, minutes: -45, reason: "Booked Court 2", bookingId: "b-mine" });
  ledger.push({ id: "s7", memberId: "sam", at: now - 86_400_000, minutes: -22, reason: "Share", bookingId: "b-mine" });
  ledger.push({ id: "s8", memberId: "me", at: now - 86_400_000, minutes: 22, reason: "Sam paid their share", bookingId: "b-mine" });
  // Someone playing right now on Court 1 (lit), and Jo invites you on Thursday-ish.
  if (slotNow) bookings.push({ id: "b-now", courtId: 1, start: slotNow, slices: 2, organiserId: "jo", partners: [], status: "checked-in", checkedInAt: slotNow + 2 * MIN });
  bookings.push({ id: "b-invite", courtId: 3, start: at(2, 18), slices: 1, organiserId: "jo", partners: [{ memberId: "me", status: "invited", shareMinutes: 22 }], status: "booked" });
  bookings.push({ id: "b-aisha", courtId: 1, start: at(1, 18), slices: 2, organiserId: "aisha", partners: [], status: "booked" });
  bookings.push({ id: "b-sam", courtId: 2, start: at(1, 19, 30), slices: 1, organiserId: "sam", partners: [], status: "booked" });
  // The league holds Court 3 on league nights.
  bookings.push({ id: "b-league", courtId: 3, start: at(1, 18), slices: 3, organiserId: "jo", partners: [], status: "booked", repeating: "every Tuesday" });

  const club: Club = {
    name: "Crusaders Squash Club",
    now,
    meId: "me",
    members,
    groups: [
      { id: "league", name: "League members", discountPct: 15, peak: true, dailyCapSlices: 3 },
      { id: "senior", name: "Seniors", discountPct: 25, peak: false, dailyCapSlices: 2 },
      { id: "junior", name: "Juniors", discountPct: 40, peak: false, dailyCapSlices: 1 },
    ],
    courts: [
      { id: 1, name: "Court 1", hidden: false, lit: !!slotNow, boxOnline: true },
      { id: 2, name: "Court 2", hidden: false, lit: false, boxOnline: true },
      { id: 3, name: "Court 3", hidden: false, lit: false, boxOnline: false },
    ],
    bookings,
    ledger,
    packages: [
      { id: "single", name: "Single game", minutes: 45, priceZar: 60 },
      { id: "ten", name: "10-game pack", minutes: 450, priceZar: 500 },
      { id: "twenty", name: "20-game pack", minutes: 900, priceZar: 900 },
    ],
    doors: [
      { id: "front", name: "Front door", state: "open" },
      { id: "gym", name: "Gym door", state: "open" },
    ],
    doorLog: [
      { at: now - 12 * MIN, memberId: "jo", doorId: "front" },
      { at: now - 40 * MIN, memberId: "aisha", doorId: "front" },
      { at: now - 3 * 3_600_000, memberId: "sam", doorId: "gym" },
    ],
    faults: [{ id: "f1", courtId: 3, text: "Court 3 box stopped answering", at: now - 47 * MIN, resolved: false }],
    results: [
      { id: "r-old", playerA: "me", playerB: "aisha", games: [3, 1], enteredBy: "me", status: "confirmed", at: now - 6 * 86_400_000 },
      { id: "r-wait", playerA: "sam", playerB: "me", games: [3, 2], enteredBy: "sam", status: "awaiting", at: now - 86_400_000 },
      { id: "r-disp", playerA: "jo", playerB: "aisha", games: [3, 0], enteredBy: "jo", status: "disputed", at: now - 2 * 86_400_000 },
    ],
    notices: [
      { id: "n1", memberId: "me", at: now - 86_400_000, text: "Sam accepted your game on Court 2.", read: false },
      { id: "n2", memberId: "me", at: now - 2 * 3_600_000, text: "Jo invited you to Court 3.", read: false },
    ],
    changes: [{ id: "c0", at: now - 86_400_000, actorId: "jo", text: "Changed the late-cancellation window from 60 to 120" }],
    settings: { lateCancelPct: 30, lateWindowMinutes: 120, horizonDays: 7, graceMinutes: 10 },
    code: "482913",
    seq: 100,
  };
  return club;
}
