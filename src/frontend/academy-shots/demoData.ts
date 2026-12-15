import { SESSION_ADMIN, type ApiRoute } from "../e2e/fixtures";
import { minutesShelf, shelfPackage, PACKAGE_IDS } from "../src/test/minutesFixtures";
import {
  adminDevice, adminDoorDevice, adminMemberPlay, memberDetail, memberTariff, monitoringSummary,
} from "../src/test/adminResponseFixtures";

/**
 * The academy's demo club: Crusaders Squash Club on a Wednesday afternoon in November, with a
 * handful of members, four courts, a door, a few boxes and a month of history.
 *
 * <p>
 * The shapes are the e2e suite's (`e2e/playersKit.ts`, `e2e/playKit.ts`, `e2e/overflow-200.spec.ts`)
 * and the typed admin builders in `src/test/adminResponseFixtures.ts`; only the VALUES are new —
 * friendly names, whole minutes, figures that add up. The browser clock is pinned to {@link NOW_MS}
 * so every shot shows the same afternoon whenever it is taken.
 * </p>
 */

export const ZONE = "Africa/Johannesburg";

/** Wednesday 18 November 2026, 15:30 at the club (UTC+2). */
export const TODAY = "2026-11-18";
export const NOW_MS = Date.parse(`${TODAY}T13:30:00.000Z`);

/** An instant `days` from today at `hh:mm` club time (South Africa keeps no DST). */
export function clubAt(days: number, hh: number, mm = 0): string {
  const d = new Date(Date.parse(`${TODAY}T00:00:00.000Z`));
  d.setUTCDate(d.getUTCDate() + days);
  d.setUTCHours(hh - 2, mm, 0, 0);
  return d.toISOString();
}

/** A club date `days` from today, `yyyy-mm-dd`. */
export function clubDate(days: number): string {
  return clubAt(days, 12).slice(0, 10);
}

const minutesAgo = (m: number) => new Date(NOW_MS - m * 60_000).toISOString();

/* ─────────────────────────────── people ─────────────────────────────── */

const uid = (n: number) => `a0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

export const ME = uid(1);
export const ADMIN = SESSION_ADMIN.user_id;

type Person = { user_id: string; name: string; email: string; number: string };
const person = (n: number, name: string): Person => ({
  user_id: uid(n),
  name,
  email: `${name.toLowerCase().replace(/[^a-z]+/g, ".")}@example.com`,
  number: `CSC-${String(1000 + n * 7)}`,
});

export const PEOPLE = {
  nomsa: person(1, "Nomsa Khumalo"),
  sam: person(2, "Sam Petersen"),
  thandi: person(3, "Thandi Mokoena"),
  pieter: person(4, "Pieter de Villiers"),
  ayesha: person(5, "Ayesha Patel"),
  liam: person(6, "Liam O'Connor"),
  zanele: person(7, "Zanele Dlamini"),
  ruan: person(8, "Ruan Botha"),
  kagiso: person(9, "Kagiso Molefe"),
  megan: person(10, "Megan Fourie"),
  sipho: person(11, "Sipho Ndlovu"),
  hannah: person(12, "Hannah Smit"),
  yusuf: person(13, "Yusuf Adams"),
  lerato: person(14, "Lerato Mahlangu"),
  alex: person(15, "Alex Naidoo"),
  jo: person(16, "Jo van Wyk"),
} as const;

const EVERYONE: Person[] = Object.values(PEOPLE);
const first = (p: Person) => p.name.split(" ")[0];
const pub = (p: Person) => ({ user_id: p.user_id, name: p.name, photo_url: null });

/* ─────────────────────────────── courts and groups ─────────────────────────────── */

export const COURTS = [1, 2, 3, 4].map((n) => ({
  id: `c0000000-0000-4000-8000-00000000000${n}`, courtNumber: n, name: `Court ${n}`,
}));
const court = (n: number) => COURTS[n - 1];

const GROUP = {
  league: { id: "60000000-0000-4000-8000-000000000001", name: "League players" },
  social: { id: "60000000-0000-4000-8000-000000000002", name: "Social members" },
  juniors: { id: "60000000-0000-4000-8000-000000000003", name: "Juniors" },
  offPeak: { id: "60000000-0000-4000-8000-000000000004", name: "Off-peak members" },
};

/* ─────────────────────────────── the member's own screens ─────────────────────────────── */

export const BOOKING = "b0000000-0000-4000-8000-000000000001";
export const INVITE_BOOKING = "b0000000-0000-4000-8000-000000000002";

const PROFILE_ME = {
  user_id: ME, email: PEOPLE.nomsa.email, is_admin: false, tenant_slug: "crusaders",
  full_name: PEOPLE.nomsa.name, membership_number: PEOPLE.nomsa.number, photo_url: null, status: "Active",
  held_minutes: 0, held_until: null, timezone: ZONE,
};

const SESSION_MEMBER = { ...SESSION_ADMIN, user_id: ME, is_admin: false };

type Row = Record<string, unknown>;

/** A ledger row as `/wallet` and `/admin/ledger` write it. */
function ledger(i: number, who: Person, type: string, signed: number, at: string, comment: string, extra: Row = {}): Row {
  return {
    id: `e0000000-0000-4000-8000-${String(i).padStart(12, "0")}`, at, from: signed < 0 ? who.name : "Crusaders Squash Club",
    to: signed < 0 ? "Crusaders Squash Club" : who.name, amountMinutes: Math.abs(signed), signedAmountMinutes: signed, type, comment,
    subjectUserId: who.user_id, subjectName: who.name, actorUserId: type === "AdminTopUp" ? ADMIN : who.user_id,
    actorName: type === "AdminTopUp" ? "Karen Jacobs" : who.name, relatedBookingId: null, ...extra,
  };
}

const MY_ENTRIES: Row[] = [
  ledger(1, PEOPLE.nomsa, "BookingCharge", -45, clubAt(0, 9, 12), "Court 2, Thu 19 Nov 18:00", { relatedBookingId: BOOKING }),
  ledger(2, PEOPLE.nomsa, "ShareTransfer", 15, clubAt(0, 9, 40), "Sam's share for Court 2", { relatedBookingId: BOOKING, counterparty_name: PEOPLE.sam.name, counterparty_user_id: PEOPLE.sam.user_id }),
  ledger(3, PEOPLE.nomsa, "TopUp", 300, clubAt(-2, 19, 5), "5 hours — PayFast"),
  ledger(4, PEOPLE.nomsa, "BookingCharge", -45, clubAt(-3, 7, 30), "Court 1, Sun 15 Nov 07:30"),
  ledger(5, PEOPLE.nomsa, "CancellationRefund", 45, clubAt(-5, 12, 10), "Court 3, Fri 13 Nov 17:15 — cancelled"),
  ledger(6, PEOPLE.nomsa, "BookingCharge", -45, clubAt(-6, 20, 2), "Court 3, Fri 13 Nov 17:15"),
  ledger(7, PEOPLE.nomsa, "BookingCharge", -60, clubAt(-9, 18, 0), "Court 4, Mon 9 Nov 18:00"),
  ledger(8, PEOPLE.nomsa, "TopUp", 60, clubAt(-12, 8, 45), "1 hour — PayFast"),
];

function wallet() {
  return {
    balance_minutes: 270, held_minutes: 15, spendable_minutes: 255, held_until: clubAt(1, 20, 45), owed_back_minutes: 0,
    entries: MY_ENTRIES, total_entries: MY_ENTRIES.length, offset: 0, limit: 100,
    share_bookings: {
      [BOOKING]: {
        booking_id: BOOKING, court_name: "Court 2", starts_at: clubAt(1, 18),
        organiser: pub(PEOPLE.nomsa), partners: [{ user_id: PEOPLE.sam.user_id, name: PEOPLE.sam.name, paid_minutes: 15 }],
      },
    },
    share_places: { [BOOKING]: { court_name: "Court 2", starts_at: clubAt(1, 18) } },
  };
}

/** One cell of the grid. */
function slot(courtNo: number, fromH: number, fromM: number, slices: number, extra: Row = {}): Row {
  const starts = clubAt(0, fromH, fromM);
  const ends = new Date(Date.parse(starts) + slices * 15 * 60_000).toISOString();
  const c = court(courtNo);
  return {
    courtId: c.id, courtNumber: c.courtNumber, startsAtUtc: starts, endsAtUtc: ends, status: "booked",
    ownerUserId: null, ownerFirstName: null, ownerPhotoUrl: null, isMine: false, bookingId: `bk-${courtNo}-${fromH}${fromM}`,
    blockLabel: null, checkedIn: null, amountChargedMinutes: null, role: null, ...extra,
  };
}

const taken = (courtNo: number, h: number, m: number, slices: number, who: Person) =>
  slot(courtNo, h, m, slices, { ownerUserId: who.user_id, ownerFirstName: first(who) });

function scheduleDay() {
  return {
    date: TODAY, timezone: ZONE, sliceMinutes: 15, dayStartMinute: 6 * 60, dayEndMinute: 22 * 60, advanceBookingDays: 14,
    penaltyPct: 30, penaltyWindowMinutes: 120, peakStartMinute: 16 * 60, peakEndMinute: 19 * 60,
    peakAdvanceHoursForRegular: 1, viewerMayBookPeak: true,
    rules: {
      clubDay: TODAY, groups: [{ id: GROUP.league.id, name: GROUP.league.name }],
      allowedWindows: [{ start: "06:00", end: "22:00" }], clubHours: { start: "06:00", end: "22:00" },
      maxSlotsPerDay: 8, maxMinutesPerDay: 120, bookedSlotsToday: 3, bookedMinutesToday: 45, remainingToday: 5,
      advanceBookingDays: 14, adminExempt: false, emptyWindowReason: null,
    },
    courts: COURTS,
    slots: [
      // The morning, already played.
      taken(1, 6, 0, 3, PEOPLE.thandi), taken(2, 6, 30, 3, PEOPLE.pieter), taken(1, 12, 15, 3, PEOPLE.liam),
      // The afternoon to come.
      taken(1, 15, 45, 3, PEOPLE.ayesha),
      taken(3, 15, 45, 3, PEOPLE.ruan),
      slot(4, 15, 0, 8, { status: "adminblock", blockLabel: "Junior coaching", bookingId: "hold-juniors" }),
      taken(2, 16, 30, 3, PEOPLE.kagiso),
      slot(1, 16, 45, 3, { ownerUserId: ME, ownerFirstName: "Nomsa", isMine: true, bookingId: "mine-today", checkedIn: false, amountChargedMinutes: 45, role: "organiser" }),
      taken(3, 17, 0, 3, PEOPLE.megan), taken(4, 17, 0, 4, PEOPLE.sipho),
      taken(2, 17, 30, 3, PEOPLE.hannah), taken(1, 18, 0, 3, PEOPLE.yusuf), taken(3, 18, 0, 3, PEOPLE.lerato),
      slot(1, 18, 45, 9, { status: "adminblock", blockLabel: "League night", bookingId: "hold-league-1" }),
      slot(2, 18, 45, 9, { status: "adminblock", blockLabel: "League night", bookingId: "hold-league-2" }),
      taken(4, 19, 0, 3, PEOPLE.zanele),
    ],
  };
}

function upcoming() {
  return {
    timezone: ZONE,
    items: [
      {
        booking_id: "mine-today", court_name: "Court 1", starts_at: clubAt(0, 16, 45), ends_at: clubAt(0, 17, 30),
        sold_ends_at: clubAt(0, 17, 30), role: "organiser", status: "booked", booked_by_club: false,
        players: [{ name: PEOPLE.nomsa.name, photo_url: null, status: "accepted" }, { name: PEOPLE.jo.name, photo_url: null, status: "accepted" }],
        my_share_minutes: 45, needs_action: false, my_paid_minutes: 45, my_owing_minutes: 0,
      },
      {
        booking_id: BOOKING, court_name: "Court 2", starts_at: clubAt(1, 18), ends_at: clubAt(1, 18, 45),
        sold_ends_at: clubAt(1, 18, 45), role: "organiser", status: "booked", booked_by_club: false,
        players: [
          { name: PEOPLE.nomsa.name, photo_url: null, status: "accepted" },
          { name: PEOPLE.sam.name, photo_url: null, status: "accepted" },
          { name: PEOPLE.alex.name, photo_url: null, status: "invited" },
        ],
        my_share_minutes: 15, needs_action: false, my_paid_minutes: 30, my_owing_minutes: 0,
      },
    ],
  };
}

function recent() {
  return {
    timezone: ZONE,
    items: [{
      booking_id: "b0000000-0000-4000-8000-000000000009", court_name: "Court 1", starts_at: clubAt(-3, 7, 30), ends_at: clubAt(-3, 8, 15),
      sold_ends_at: clubAt(-3, 8, 15), role: "organiser", status: "completed", booked_by_club: false,
      players: [{ name: PEOPLE.nomsa.name, photo_url: null, status: "accepted" }, { name: PEOPLE.sam.name, photo_url: null, status: "accepted" }],
      my_share_minutes: 45, needs_action: false, my_paid_minutes: 45, my_owing_minutes: 0, result_status: "confirmed", can_record: false,
    }],
  };
}

function seat(n: number, who: Person | null, over: Row = {}): Row {
  return {
    participant_id: `p0000000-0000-4000-8000-00000000000${n}`, seat: n, team: n <= 2 ? "A" : "B",
    kind: n === 1 ? "organiser" : who ? "member" : "open_link", user_id: who?.user_id ?? null, name: who?.name ?? null,
    photo_url: null, status: "accepted", share_minutes: 15, weight: 1, consented_minutes: 15, paid_minutes: 15, target_minutes: 15,
    unpaid_minutes: 0, needs_consent: false, settled_outside: false, lapsed: false, checked_in_at: null,
    invited_at: clubAt(0, 9, 12), responded_at: clubAt(0, 9, 40), ...over,
  };
}

/** Tomorrow's doubles on Court 2: Nomsa organising, Sam in and paid, Alex still to answer. */
function bookingDetail() {
  return {
    booking_id: BOOKING, court_id: court(2).id, court_name: "Court 2",
    starts_at: clubAt(1, 18), ends_at: clubAt(1, 18, 45), sold_ends_at: clubAt(1, 18, 45), status: "booked", split_mode: "equal",
    viewer: { role: "organiser", participant_id: "p0000000-0000-4000-8000-000000000001" },
    organiser: pub(PEOPLE.nomsa),
    players: [
      seat(1, PEOPLE.nomsa, { consented_minutes: 0, paid_minutes: 0, target_minutes: 0 }),
      seat(2, PEOPLE.sam),
      seat(3, PEOPLE.alex, { status: "invited", consented_minutes: 0, paid_minutes: 0, unpaid_minutes: 15, responded_at: null }),
    ],
    money: {
      price_minutes: 45, organiser_owed_minutes: 45, shares_received_minutes: 15, organiser_net_minutes: 30,
      unpaid_minutes: 15, share_deadline: clubAt(1, 20, 45), is_split: true,
    },
    attendance: { checked_in_at: null, players_checked_in: 0 },
    permissions: {
      can_invite: true, can_change_split: true, can_cancel: true, can_accept: false, can_decline: false,
      can_withdraw: false, withdraw_closes_at: clubAt(1, 16),
    },
    timezone: ZONE,
  };
}

/** One of Thandi's coming games, as an admin opening it reads it. */
function thandiGame(id: string, days: number, hh: number, mm: number, courtNo: number, partner: Person): Row {
  return {
    ...bookingDetail(),
    booking_id: id, court_id: court(courtNo).id, court_name: `Court ${courtNo}`,
    starts_at: clubAt(days, hh, mm), ends_at: clubAt(days, hh, mm + 45), sold_ends_at: clubAt(days, hh, mm + 45), split_mode: "equal",
    viewer: { role: "admin", participant_id: null }, organiser: pub(PEOPLE.thandi),
    players: [
      seat(1, PEOPLE.thandi, { consented_minutes: 0, paid_minutes: 0, target_minutes: 0, share_minutes: 23 }),
      seat(2, partner, { share_minutes: 22, consented_minutes: 22, paid_minutes: 22, target_minutes: 22 }),
    ],
    money: { price_minutes: 45, organiser_owed_minutes: 45, shares_received_minutes: 22, organiser_net_minutes: 23, unpaid_minutes: 0,
      share_deadline: clubAt(days, hh + 2, mm + 45), is_split: true },
    permissions: { can_invite: true, can_change_split: true, can_cancel: true, can_accept: false, can_decline: false, can_withdraw: false, withdraw_closes_at: null },
  };
}

/** Thandi has asked Nomsa to make up a four on Friday evening. */
function invite() {
  return {
    participant_id: "p0000000-0000-4000-8000-000000000021", booking_id: INVITE_BOOKING, status: "invited",
    seat: 3, team: "B", open_link: false, court_name: "Court 3",
    starts_at: clubAt(2, 17, 30), ends_at: clubAt(2, 18, 15),
    organiser: pub(PEOPLE.thandi), players: 4, share_minutes: 12, to_pay_minutes: 12, needs_consent: false, consented_minutes: 12,
    balance_minutes: 270, spendable_minutes: 255, held_minutes: 15, owed_back_minutes: 0, balance_after_minutes: 243,
    short_by_minutes: 0, share_deadline: clubAt(2, 20, 15), cap: null, timezone: ZONE, added_by_club: false,
    share_changed_by: null, share_changed_by_name: null,
  };
}

function notifications() {
  return {
    timezone: ZONE, unread_count: 2, next_cursor: null,
    items: [
      { id: "n1", kind: "players.invited", headline: "Thandi Mokoena asked you to play — Court 3, Fri 17:30", link: "/bookings/invites", booking_id: INVITE_BOOKING, created_at: minutesAgo(25), read_at: null },
      { id: "n2", kind: "players.share_moved", headline: "Sam Petersen paid his 15-minute share for Court 2, Thu 18:00", link: `/bookings/${BOOKING}`, booking_id: BOOKING, created_at: minutesAgo(350), read_at: null },
      { id: "n3", kind: "players.response", headline: "Jo van Wyk is in for Court 1 today at 16:45", link: "/bookings/mine-today", booking_id: "mine-today", created_at: minutesAgo(1440), read_at: minutesAgo(1400) },
      { id: "n4", kind: "players.reminder", headline: "Your game on Court 1 starts in 2 hours", link: "/bookings/b0000000-0000-4000-8000-000000000009", booking_id: null, created_at: minutesAgo(4500), read_at: minutesAgo(4480) },
    ],
  };
}

const WEEKS = ["08-31", "09-07", "09-14", "09-21", "09-28", "10-05", "10-12", "10-19", "10-26", "11-02", "11-09", "11-16"];

function myPlay() {
  return {
    as_of: new Date(NOW_MS).toISOString(), timezone: ZONE,
    settings: { monthly_goal_minutes: 600, celebrations_enabled: true },
    ring: { month: "2026-11", goal_minutes: 600, attended_minutes: 405, sessions: 9, reached: false },
    streak: {
      current_weeks: 7, longest_weeks: 11, rest_weeks_banked: 1, rest_every_weeks: 4, rest_cap: 2, this_week: "pending",
      weeks: WEEKS.map((d, i) => ({ week_start: `2026-${d}`, state: i === 11 ? "pending" : i === 3 ? "rest" : i === 1 ? "missed" : "attended" })),
    },
    pause: { active: false, started_at: null, weeks_used_this_year: 2, weeks_per_year: 8 },
    stats: {
      sessions_attended: 58, minutes_on_court: 2610, minutes_this_year: 1980,
      matches_played: 21, matches_won: 12, matches_lost: 9, games_won: 47, games_lost: 39, win_rate_percent: 57,
    },
    partners: [
      { ...pub(PEOPLE.sam), sessions: 14 }, { ...pub(PEOPLE.jo), sessions: 9 }, { ...pub(PEOPLE.thandi), sessions: 6 },
    ],
    opponents: [
      { ...pub(PEOPLE.sam), matches: 6, won: 4, lost: 2 }, { ...pub(PEOPLE.ayesha), matches: 4, won: 1, lost: 3 },
    ],
    form: [
      { result_id: "r1", booking_id: "b0000000-0000-4000-8000-000000000009", starts_at: clubAt(-3, 7, 30), outcome: "won" },
      { result_id: "r2", booking_id: "b0000000-0000-4000-8000-000000000010", starts_at: clubAt(-6, 17, 15), outcome: "lost" },
      { result_id: "r3", booking_id: "b0000000-0000-4000-8000-000000000011", starts_at: clubAt(-9, 18), outcome: "won" },
    ],
    badges: [
      { key: "first_session", name: "First court", description: "Played your first session at the club.", earned: true, awarded_at: "2026-03-02T05:31:00Z", progress: null },
      { key: "sessions_50", name: "Regular", description: "Played 50 sessions.", earned: true, awarded_at: "2026-08-14T05:31:00Z", progress: null },
      { key: "sessions_100", name: "Centurion", description: "Played 100 sessions.", earned: false, awarded_at: null, progress: { value: 58, target: 100 } },
      { key: "streak_12", name: "Twelve-week streak", description: "Played every week for 12 weeks.", earned: false, awarded_at: null, progress: { value: 7, target: 12 } },
      { key: "night_owl", name: "Night owl", description: "Played a session that started at 21:00 or later.", earned: true, awarded_at: "2026-05-20T19:10:00Z", progress: null },
    ],
  };
}

const playerOf = (p: Person) => ({ player_key: `u:${p.user_id}`, kind: "member", user_id: p.user_id, name: p.name, photo_url: null });

function myResult(i: number, opponent: Person, daysAgo: number, hh: number, games: { a: number; b: number }[], courtName: string): Row {
  const a = games.filter((g) => g.a > g.b).length;
  const b = games.length - a;
  const at = clubAt(-daysAgo, hh);
  return {
    result_id: `r0000000-0000-4000-8000-00000000000${i}`, booking_id: `b0000000-0000-4000-8000-00000000001${i}`,
    status: "confirmed", format: games.length > 3 || a === 3 || b === 3 ? "best_of_5" : "best_of_3", games, games_won: { a, b },
    winner: a > b ? "a" : "b", sides: { a: [playerOf(PEOPLE.nomsa)], b: [playerOf(opponent)] },
    submitted_by: { user_id: ME, name: PEOPLE.nomsa.name }, submitted_at: at, edited_at: null, version: 1,
    confirm_due_at: null, confirmed_at: at, auto_confirmed: false, confirmed_by: { user_id: opponent.user_id, name: opponent.name },
    disputed_at: null, disputed_by: null, dispute_note: null, closed_at: null, closed_by_admin: false,
    viewer_side: "a", viewer_outcome: a > b ? "won" : "lost", court_name: courtName, starts_at: at,
  };
}

function myResults() {
  return {
    timezone: ZONE, next_cursor: null,
    items: [
      myResult(1, PEOPLE.sam, 3, 7, [{ a: 11, b: 7 }, { a: 9, b: 11 }, { a: 11, b: 5 }, { a: 11, b: 8 }], "Court 1"),
      myResult(2, PEOPLE.ayesha, 6, 17, [{ a: 8, b: 11 }, { a: 11, b: 9 }, { a: 6, b: 11 }], "Court 3"),
      myResult(3, PEOPLE.sam, 9, 18, [{ a: 11, b: 4 }, { a: 11, b: 9 }], "Court 4"),
      myResult(4, PEOPLE.liam, 14, 19, [{ a: 11, b: 13 }, { a: 11, b: 6 }, { a: 11, b: 9 }], "Court 2"),
    ],
  };
}

const MY_DAILY = Array.from({ length: 30 }, (_, i) => {
  const date = clubDate(i - 29);
  const played = [2, 5, 9, 12, 15, 19, 22, 26, 29].includes(i);
  return {
    date, top_ups_minutes: i === 17 ? 60 : i === 27 ? 300 : 0, booking_charges_minutes: played ? 45 : 0, refunds_minutes: i === 24 ? 45 : 0,
    penalties_minutes: 0, adjustments_minutes: 0, reversals_minutes: 0, share_transfers_minutes: i === 29 ? 15 : 0,
    net_movement_minutes: 0, bookings: played ? 1 : 0, no_shows: 0, spent_minutes: played ? 45 : 0,
    attended: played ? 1 : 0, minutes_on_court: played ? 45 : 0, balance_minutes: 270,
  };
});

/** Every read the member's screens make, answered. */
export function memberRoutes(): ApiRoute[] {
  return [
    { path: "/api/v1/whoami", body: SESSION_MEMBER },
    { path: "/api/v1/session", body: SESSION_MEMBER },
    { path: "/api/v1/me/profile", body: PROFILE_ME },
    { path: "/api/v1/wallet", body: wallet() },
    { method: "POST", path: "/api/v1/wallet/stream-ticket", status: 503, body: { error: "stream_unavailable" } },
    { path: "/api/v1/me/notifications/unread-count", body: { unread_count: 2 } },
    { path: "/api/v1/me/notifications", body: notifications() },
    { path: "/api/v1/me/invites", body: { items: [invite()], count: 1, timezone: ZONE } },
    { path: "/api/v1/me/door/history", body: { items: [], next_cursor: null, retention_days: 90, timezone: ZONE } },
    {
      path: "/api/v1/me/door",
      body: {
        doors: true, doors_shut: "none", timezone: ZONE, policy: "active_member", membership: "active", membership_detail: "active",
        is_club_admin: false,
        next_booking: { starts_at: clubAt(0, 16, 45), ends_at: clubAt(0, 17, 30), court_number: 1, door_opens_at: clubAt(0, 16, 15), door_closes_at: clubAt(0, 17, 50) },
        early_entry_minutes: 30, roster_max_entries: 48, contact: { phone: "021 555 0134", email: "info@crusaders.example.com" },
        door_log_retention_days: 90, last_decision: null,
      },
    },
    { path: "/api/v1/me/play/celebrations", body: { timezone: ZONE, items: [] } },
    { path: "/api/v1/me/play/results", body: myResults() },
    { path: "/api/v1/me/play", body: myPlay() },
    { path: "/api/v1/me/webauthn/credentials", body: [] },
    { path: "/api/v1/schedule", body: scheduleDay() },
    { path: "/api/v1/me/bookings/upcoming", body: upcoming() },
    { path: "/api/v1/me/bookings/recent", body: recent() },
    { path: `/api/v1/bookings/${BOOKING}`, body: bookingDetail() },
    {
      path: "/api/v1/minutes/packages",
      body: minutesShelf({
        discount: { bps: 1000, group: GROUP.league },
        packages: [
          shelfPackage({ id: PACKAGE_IDS.hour, name: "1 hour", minutes: 60, list_price_zar: 120, discount_bps: 1000, price_zar: 108, saving_zar: null, saving_pct: null }),
          shelfPackage({ discount_bps: 1000, price_zar: 495, saving_zar: 45, saving_pct: 8 }),
          shelfPackage({ id: PACKAGE_IDS.ten, name: "10 hours", minutes: 600, list_price_zar: 1000, discount_bps: 1000, price_zar: 900, saving_zar: 180, saving_pct: 16 }),
        ],
      }),
    },
    {
      path: "/api/v1/reports/me/wallet",
      body: {
        from: clubDate(-29), to: TODAY, top_ups_minutes: 360, spent_minutes: 405, refunds_minutes: 45, penalties_minutes: 0,
        adjustments_minutes: 0, reversals_minutes: 0, net_movement_minutes: 0, penalty_count: 0, attended_bookings: 9, minutes_on_court: 405,
      },
    },
    { path: "/api/v1/reports/me/daily", body: MY_DAILY },
  ];
}

/* ─────────────────────────────── the admin console ─────────────────────────────── */

export const FOCUS_MEMBER = PEOPLE.thandi.user_id;

const groupsOf = (i: number) => {
  const chip = (g: { id: string; name: string }, extra: Row = {}) => ({ id: g.id, name: g.name, system_key: null, package_discount_bps: null, peak_priority: null, ...extra });
  if (i % 4 === 0) return [chip(GROUP.league, { package_discount_bps: 1000, peak_priority: true })];
  if (i % 4 === 1) return [chip(GROUP.social)];
  if (i % 4 === 2) return [chip(GROUP.offPeak)];
  return [chip(GROUP.social), chip(GROUP.juniors)];
};

function adminMemberRow(p: Person, i: number): Row {
  return {
    user_id: p.user_id, membership_id: `m0000000-0000-4000-8000-${p.user_id.slice(-12)}`, full_name: p.name, email: p.email,
    membership_number: p.number, status: i === 13 ? "PendingApproval" : i === 9 ? "Suspended" : "Active", email_verified: true,
    balance_minutes: [270, 135, 420, 60, 0, 315, 90, 180, 45, 240, 600, 75, 150, 0, 210, 30][i] ?? 120,
    created_at: clubAt(-300 + i * 17, 10), photo_url: null, is_admin: false, admin_source: null, rejection_reason: null,
    groups: groupsOf(i),
  };
}

const MEMBERS = EVERYONE.map(adminMemberRow);

const THANDI_ENTRIES: Row[] = [
  ledger(101, PEOPLE.thandi, "BookingCharge", -45, clubAt(0, 5, 40), "Court 1, Wed 18 Nov 06:00"),
  ledger(102, PEOPLE.thandi, "AdminTopUp", 300, clubAt(-1, 17, 20), "5 hours — cash at the desk"),
  ledger(103, PEOPLE.thandi, "BookingCharge", -45, clubAt(-4, 6, 0), "Court 2, Sat 14 Nov 07:00"),
  ledger(104, PEOPLE.thandi, "LateCancellationPenalty", -13, clubAt(-6, 16, 50), "Court 3, Thu 12 Nov 17:30 — cancelled late"),
  ledger(105, PEOPLE.thandi, "BookingCharge", -60, clubAt(-8, 18, 10), "Court 4, Tue 10 Nov 18:00"),
  ledger(106, PEOPLE.thandi, "TopUp", 60, clubAt(-11, 9, 0), "1 hour — PayFast"),
];

function thandiDetail() {
  return {
    ...memberDetail(),
    user_id: PEOPLE.thandi.user_id, membership_id: `m0000000-0000-4000-8000-${PEOPLE.thandi.user_id.slice(-12)}`,
    full_name: PEOPLE.thandi.name, email: PEOPLE.thandi.email, membership_number: PEOPLE.thandi.number,
    created_at: "2025-02-11T08:00:00Z", last_login_at: minutesAgo(90), email_verified: true,
    groups: [{ id: GROUP.league.id, name: GROUP.league.name, system_key: null, package_discount_bps: 1000, peak_priority: true }],
    tariff: { ...memberTariff(), package_discount_bps: 1000, discount_group_id: GROUP.league.id, peak_priority: true },
    balance_minutes: 420, held_minutes: 0, owed_back_minutes: 0, held_until: null, held_parts: [], passkey_count: 1,
    fingerprints: { count: 1, enrolments: [{ template_id: "t1", finger_label: "Right index", enrolled_at: "2025-02-12T09:30:00Z" }] },
    next_bookings: [memberBooking(1, 2, 17, 30, 3, "booked"), memberBooking(2, 5, 7, 0, 1, "booked")],
    counts_30d: { bookings: 11, no_shows: 0, sessions_played: 10 },
  };
}

function memberBooking(i: number, days: number, hh: number, mm: number, courtNo: number, status: string, extra: Row = {}): Row {
  return {
  booking_id: `tb-${i}`, court_id: court(courtNo).id, court_name: `Court ${courtNo}`, starts_at: clubAt(days, hh, mm),
  ends_at: clubAt(days, hh, mm + 45), sold_ends_at: clubAt(days, hh, mm + 45), status, charged_minutes: 45, cost_minutes: 45,
  checked_in_at: status === "completed" ? clubAt(days, hh, mm + 2) : null, cancelled_at: null,
  booked_by: { user_id: PEOPLE.thandi.user_id, name: PEOPLE.thandi.name, is_self: true }, role: "organiser",
  organiser: { user_id: PEOPLE.thandi.user_id, name: PEOPLE.thandi.name, is_self: true }, ...extra,
  };
}

const ADMIN_PROFILE = {
  user_id: ADMIN, email: "karen.jacobs@example.com", is_admin: true, tenant_slug: "crusaders", full_name: "Karen Jacobs",
  membership_number: "CSC-1001", photo_url: null, status: "Active", held_minutes: 0, held_until: null, timezone: ZONE,
};

function groups() {
  const g = (base: { id: string; name: string }, over: Row) => ({
    id: base.id, name: base.name, description: null, status: "active", sort_order: 0, is_system_default: false, system_key: null,
    package_discount_bps: null, peak_priority: null, caps: { max_slots_per_day: null, max_minutes_per_day: null, advance_booking_days: null },
    windows: [], member_count: 0, ...over,
  });
  const weekdays = ["mon", "tue", "wed", "thu", "fri"];
  return {
    groups: [
      g(GROUP.league, { description: "Plays in the Western Province league", package_discount_bps: 1000, peak_priority: true, member_count: 38, sort_order: 0 }),
      g(GROUP.social, { description: "Everyone else, any time the club is open", member_count: 112, sort_order: 1, is_system_default: true,
        caps: { max_slots_per_day: 4, max_minutes_per_day: 90, advance_booking_days: 7 } }),
      g(GROUP.offPeak, { description: "Weekdays before four, at a lower fee", member_count: 27, sort_order: 2,
        windows: weekdays.map((day) => ({ day, start: "06:00", end: "16:00" })) }),
      g(GROUP.juniors, { description: "Under-18s — weekday afternoons and Saturday mornings", member_count: 19, sort_order: 3,
        caps: { max_slots_per_day: 2, max_minutes_per_day: 60, advance_booking_days: 7 },
        windows: [...weekdays.map((day) => ({ day, start: "14:00", end: "18:00" })), { day: "sat", start: "08:00", end: "12:00" }] }),
    ],
  };
}

function adminPackages() {
  const p = (id: string, name: string, minutes: number, price: number, group: { id: string; name: string } | null, sort: number) => ({
    id, name, minutes, price_zar: price, group, sort_order: sort, status: "active", created_at: "2026-03-01T08:00:00Z", updated_at: "2026-10-01T08:00:00Z",
  });
  return {
    packages: [
      p(PACKAGE_IDS.hour, "1 hour", 60, 120, null, 0),
      p(PACKAGE_IDS.five, "5 hours", 300, 550, null, 1),
      p(PACKAGE_IDS.ten, "10 hours", 600, 1000, null, 2),
      p("70000000-0000-4000-8000-000000000001", "Junior term pass", 480, 600, GROUP.juniors, 3),
      p("70000000-0000-4000-8000-000000000002", "Off-peak 10 hours", 600, 800, GROUP.offPeak, 4),
    ],
  };
}

const ADMIN_LEDGER: Row[] = [
  ledger(201, PEOPLE.kagiso, "BookingCharge", -45, minutesAgo(12), "Court 2, Wed 18 Nov 16:30"),
  ledger(202, PEOPLE.megan, "TopUp", 300, minutesAgo(48), "5 hours — PayFast"),
  ledger(203, PEOPLE.ayesha, "BookingCharge", -45, minutesAgo(75), "Court 1, Wed 18 Nov 15:45"),
  ledger(204, PEOPLE.sam, "ShareTransfer", -15, minutesAgo(350), "Share for Court 2, Thu 19 Nov 18:00", { counterparty_name: PEOPLE.nomsa.name, counterparty_user_id: ME }),
  ledger(205, PEOPLE.nomsa, "ShareTransfer", 15, minutesAgo(350), "Share from Sam Petersen", { counterparty_name: PEOPLE.sam.name, counterparty_user_id: PEOPLE.sam.user_id }),
  ledger(206, PEOPLE.nomsa, "BookingCharge", -45, minutesAgo(380), "Court 2, Thu 19 Nov 18:00"),
  ledger(207, PEOPLE.liam, "NoShowPenalty", -15, minutesAgo(520), "Court 3, Wed 18 Nov 07:00 — nobody checked in"),
  ledger(208, PEOPLE.thandi, "AdminTopUp", 300, minutesAgo(1300), "5 hours — cash at the desk"),
  ledger(209, PEOPLE.ruan, "CancellationRefund", 45, minutesAgo(1500), "Court 4, Thu 19 Nov 07:00 — cancelled"),
  ledger(210, PEOPLE.hannah, "AdminAdjustment", 15, minutesAgo(2000), "Goodwill — lights failed mid-game"),
  ledger(211, PEOPLE.zanele, "TopUp", 600, minutesAgo(2600), "10 hours — PayFast"),
  ledger(212, PEOPLE.yusuf, "BookingCharge", -45, minutesAgo(2900), "Court 1, Tue 17 Nov 18:00"),
];

const ADMIN_DAILY = Array.from({ length: 30 }, (_, i) => {
  const wave = [0.8, 1, 1.1, 1.3, 1.2, 0.6, 0.7][i % 7];
  const bookings = Math.round(18 * wave);
  return {
    date: clubDate(i - 29), top_ups_minutes: [600, 300, 900, 360, 0, 1200, 300][i % 7], booking_charges_minutes: bookings * 45,
    refunds_minutes: 45 * (i % 3), penalties_minutes: 15 * (i % 2), adjustments_minutes: 0, reversals_minutes: 0,
    share_transfers_minutes: 0, net_movement_minutes: 0, bookings, no_shows: i % 4 === 0 ? 1 : 0,
  };
});

const BOX = (n: number) => `CB-0${n}`;

function boardCourt(n: number, over: Row): Row {
  const device = {
    device_id: `d0000000-0000-4000-8000-00000000000${n}`, device_code: BOX(Math.ceil(n / 2)), name: `Courts ${n % 2 ? `${n}–${n + 1}` : `${n - 1}–${n}`} box`,
    relay: n % 2 ? "A" : "B", link: "online", last_seen_at: minutesAgo(0.2), silent_seconds: 12, offline_after_seconds: 180,
    firmware: "3.4.1", mega_version: "3.0", open_errors: { critical: 0, error: 0, warning: 0, info: 0 }, mac_address: null,
  };
  return {
    court_id: court(n).id, court_number: n, name: `Court ${n}`, is_active: true, lights: null, current: null, next: null,
    device, door: null, boxes_on_court: 1, other_boxes: [], remote: { can_switch_on: true, can_switch_off: false, cannot_reason: null, max_minutes: 90, last: null },
    ...over,
  };
}

function controlBoard() {
  const lightsOn = (who: Person, from: string, until: string) => ({
    state: "on", since: from, until, seconds_remaining: Math.round((Date.parse(until) - NOW_MS) / 1000), stale: false, as_of: minutesAgo(0.2),
    confirmed_at: from, confirmed_state: "on", turned_on_by: { kind: "member", user_id: who.user_id, name: who.name, photo_url: null }, from_booking_id: null,
  });
  return {
    generated_at: new Date(NOW_MS).toISOString(), timezone: ZONE, slice_minutes: 15, club_day: TODAY,
    realtime: { poll_seconds: 15, resync_seconds: 60, fallback_after_failures: 3, fallback_window_seconds: 60 },
    boxes: [],
    courts: [
      boardCourt(1, {
        lights: lightsOn(PEOPLE.ayesha, clubAt(0, 15, 44), clubAt(0, 16, 30)),
        current: { booking_id: "bk-1-1545", starts_at: clubAt(0, 15, 45), ends_at: clubAt(0, 16, 30), status: "booked", kind: "booking", label: null,
          booked_by: pub(PEOPLE.ayesha), checked_in_at: clubAt(0, 15, 44), amount_minutes: 45, minutes_remaining: 60 },
        next: { booking_id: "mine-today", starts_at: clubAt(0, 16, 45), minutes_until: 75, kind: "booking", label: null, booked_by: pub(PEOPLE.nomsa) },
      }),
      boardCourt(2, {
        next: { booking_id: "bk-2-1630", starts_at: clubAt(0, 16, 30), minutes_until: 60, kind: "booking", label: null, booked_by: pub(PEOPLE.kagiso) },
      }),
      boardCourt(3, {
        lights: lightsOn(PEOPLE.ruan, clubAt(0, 15, 46), clubAt(0, 16, 30)),
        current: { booking_id: "bk-3-1545", starts_at: clubAt(0, 15, 45), ends_at: clubAt(0, 16, 30), status: "booked", kind: "booking", label: null,
          booked_by: pub(PEOPLE.ruan), checked_in_at: clubAt(0, 15, 46), amount_minutes: 45, minutes_remaining: 60 },
        next: { booking_id: "bk-3-170", starts_at: clubAt(0, 17), minutes_until: 90, kind: "booking", label: null, booked_by: pub(PEOPLE.megan) },
      }),
      boardCourt(4, {
        lights: { ...lightsOn(PEOPLE.sipho, clubAt(0, 15), clubAt(0, 17)), turned_on_by: { kind: "admin", user_id: ADMIN, name: "Karen Jacobs", photo_url: null } },
        current: { booking_id: "hold-juniors", starts_at: clubAt(0, 15), ends_at: clubAt(0, 17), status: "adminblock", kind: "block", label: "Junior coaching",
          booked_by: null, checked_in_at: null, amount_minutes: null, minutes_remaining: 90 },
        next: { booking_id: "bk-4-170", starts_at: clubAt(0, 17), minutes_until: 90, kind: "booking", label: null, booked_by: pub(PEOPLE.sipho) },
      }),
    ],
  };
}

function fault(i: number, over: Row): Row {
  return {
    id: `f0000000-0000-4000-8000-00000000000${i}`, device_id: "d0000000-0000-4000-8000-000000000002", device_code: BOX(2),
    device_name: "Courts 3–4 box", device_kind: "CourtBox", claimed_mac: null, source: "device", code: "scanner_timeout",
    severity: "warning", detail: null, court: 3, first_seen_at: minutesAgo(600), last_seen_at: minutesAgo(30), count: 3,
    resolved_at: null, resolved_by_name: null, resolution_note: null, headline: "The scanner stopped answering", ...over,
  };
}

function faults() {
  const rows = [
    fault(1, { severity: "error", code: "scanner_timeout", detail: "QR scanner gave no reply in 800 ms", count: 7, headline: "The scanner on Court 3 stopped answering" }),
    fault(2, { severity: "warning", code: "relay_cmd_dropped", court: 4, count: 2, first_seen_at: minutesAgo(1500), last_seen_at: minutesAgo(1400),
      headline: "A lights command to Court 4 was not acknowledged" }),
    fault(3, { device_id: "d0000000-0000-4000-8000-000000000003", device_code: "gate-front", device_name: "Front door", device_kind: "DoorGate",
      severity: "info", code: "clock_resync", court: null, count: 1, first_seen_at: minutesAgo(3000), last_seen_at: minutesAgo(3000),
      headline: "The front door set its clock from the club" }),
  ];
  return { rows, total: rows.length, cursor: null, retention_days: 90, timezone: ZONE, counts: { critical: 0, error: 1, warning: 1, info: 1 },
    range: { from: clubAt(-7, 0), to: new Date(NOW_MS).toISOString() } };
}

function devices() {
  const seen = minutesAgo(0.3);
  return [
    { ...adminDevice(), id: "d0000000-0000-4000-8000-000000000001", device_code: BOX(1), name: "Courts 1–2 box", kind: "CourtBox", hardware: "RaspberryPi5",
      court_numbers: [1, 2], mac_address: "d8:3a:dd:41:0c:11", last_seen_at: seen, last_ip_address: "192.168.10.21", running_version: "3.4.1",
      created_at: "2026-02-01T08:00:00Z", auto_registered: false },
    { ...adminDevice(), id: "d0000000-0000-4000-8000-000000000002", device_code: BOX(2), name: "Courts 3–4 box", kind: "CourtBox", hardware: "RaspberryPi5",
      court_numbers: [3, 4], mac_address: "d8:3a:dd:41:0c:12", last_seen_at: seen, last_ip_address: "192.168.10.22", running_version: "3.4.1",
      created_at: "2026-02-01T08:00:00Z", auto_registered: false },
  ];
}

function doorDevice() {
  return {
    ...adminDoorDevice(), id: "d0000000-0000-4000-8000-000000000003", device_code: "gate-front", name: "Front door", kind: "DoorGate",
    hardware: "Esp32", court_numbers: [], gate_key: "front", mac_address: "24:6f:28:9a:10:03", last_seen_at: minutesAgo(0.4),
    last_ip_address: "192.168.10.30", running_version: "1.6.0", created_at: "2026-03-10T08:00:00Z", auto_registered: false,
    location_note: "Main entrance, beside reception", power_loss_behaviour: "fail_secure",
  };
}

function doorsView() {
  const door = doorDevice();
  return {
    day_started_at: clubAt(0, 0), timezone: ZONE, shut_all_active: false,
    shut_together: [{ id: door.id, name: door.name, gate_key: door.gate_key }], shut_individually: [],
    doors: [{ device: door, today: { released: 64, refused: 3 }, signals: [] }],
  };
}

function change(i: number, over: Row): Row {
  return {
    id: `cc000000-0000-4000-8000-00000000000${i}`, occurred_at: minutesAgo([0, 90, 400, 1200, 1700][i]), actor: { user_id: ADMIN, name: "Karen Jacobs", email: ADMIN_PROFILE.email },
    area: "group", action: "group.updated", headline: "", subject: null, reason: null, changes: [], ...over,
  };
}

function changes() {
  const rows = [
    change(1, { area: "settings", action: "settings.updated", headline: "Changed the late-cancellation window", subject: { kind: "settings", id: "club", label: "Club settings" },
      changes: [{ field: "penalty_window_minutes", label: "Late-cancellation window", before: "60", after: "120" }] }),
    change(2, { area: "group", action: "group.updated", headline: "Changed Juniors' booking hours", subject: { kind: "group", id: GROUP.juniors.id, label: GROUP.juniors.name },
      changes: [{ field: "windows", label: "Booking hours", before: "Weekdays 15:00–18:00", after: "Weekdays 14:00–18:00" }] }),
    change(3, { area: "package", action: "package.created", headline: "Added the Off-peak 10 hours package", subject: { kind: "package", id: "70000000-0000-4000-8000-000000000002", label: "Off-peak 10 hours" },
      changes: [{ field: "price_zar", label: "Price", before: null, after: "R800" }] }),
    change(4, { area: "court", action: "court.updated", headline: "Renamed Court 4", subject: { kind: "court", id: court(4).id, label: "Court 4" },
      changes: [{ field: "name", label: "Name", before: "Glass court", after: "Court 4" }] }),
  ];
  return { rows, total: rows.length, cursor: null, timezone: ZONE, retention: "Kept for 7 years", range: { from: clubAt(-30, 0), to: new Date(NOW_MS).toISOString() } };
}

function schedules() {
  const row = (id: string, over: Row) => ({
    id, name: "", label: "", days: ["tue"], start: "18:00", end: "21:00", start_date: "2026-08-04", end_date: "2026-12-15", interval_weeks: 1,
    status: "active", courts: [], created_by_name: "Karen Jacobs", ...over,
  });
  return {
    timezone: ZONE,
    schedules: [
      row("50000000-0000-4000-8000-000000000001", { name: "League night", label: "League night", days: ["wed"], start: "18:45", end: "21:00",
        courts: [{ id: court(1).id, name: "Court 1" }, { id: court(2).id, name: "Court 2" }], next_occurrence: clubAt(0, 18, 45) }),
      row("50000000-0000-4000-8000-000000000002", { name: "Junior coaching", label: "Junior coaching", days: ["mon", "wed", "fri"], start: "15:00", end: "17:00",
        courts: [{ id: court(4).id, name: "Court 4" }], start_date: "2026-07-20", end_date: "2026-12-04", next_occurrence: clubAt(2, 15) }),
      row("50000000-0000-4000-8000-000000000003", { name: "Ladies' morning", label: "Ladies' morning", days: ["sat"], start: "08:00", end: "10:00",
        courts: [{ id: court(3).id, name: "Court 3" }], start_date: "2026-09-05", end_date: null, next_occurrence: clubAt(3, 8) }),
    ],
  };
}

function adminResult(i: number, a: Person, b: Person, over: Row): Row {
  const games = [{ a: 11, b: 8 }, { a: 7, b: 11 }, { a: 11, b: 9 }];
  return {
    result_id: `r0000000-0000-4000-8000-00000000010${i}`, booking_id: `b0000000-0000-4000-8000-00000000010${i}`, status: "confirmed",
    format: "best_of_3", games, games_won: { a: 2, b: 1 }, winner: "a", sides: { a: [playerOf(a)], b: [playerOf(b)] },
    submitted_by: { user_id: a.user_id, name: a.name }, submitted_at: clubAt(-i, 19), edited_at: null, version: 1,
    confirm_due_at: null, confirmed_at: clubAt(-i, 20), auto_confirmed: false, confirmed_by: { user_id: b.user_id, name: b.name },
    disputed_at: null, disputed_by: null, dispute_note: null, closed_at: null, closed_by_admin: false,
    court_name: `Court ${(i % 4) + 1}`, starts_at: clubAt(-i, 18), organiser: { user_id: a.user_id, name: a.name }, ...over,
  };
}

function adminResults() {
  const items = [
    adminResult(1, PEOPLE.pieter, PEOPLE.liam, { status: "disputed", confirmed_at: null, confirmed_by: null, disputed_at: clubAt(-1, 21),
      disputed_by: { user_id: PEOPLE.liam.user_id, name: PEOPLE.liam.name }, dispute_note: "The third game was 11–9 to me, not to Pieter." }),
    adminResult(2, PEOPLE.megan, PEOPLE.hannah, { status: "disputed", confirmed_at: null, confirmed_by: null, disputed_at: clubAt(-2, 20),
      disputed_by: { user_id: PEOPLE.hannah.user_id, name: PEOPLE.hannah.name }, dispute_note: "We only played two games." }),
  ];
  return { items, next_cursor: null, count: items.length };
}

const SETTINGS = {
  slice_minutes: 15, advance_booking_days: 14, day_start_minute: 360, day_end_minute: 1320, penalty_pct: 30, grace_window_minutes: 5,
  penalty_window_minutes: 120, timezone: ZONE,
  button_map: ["court:A", "court:B", "court:C", "court:D", "minutes:15", "minutes:30", "minutes:45", "minutes:60"],
  operating_hours: { mon: "06:00-22:00", tue: "06:00-22:00", wed: "06:00-22:00", thu: "06:00-22:00", fri: "06:00-22:00", sat: "07:00-20:00", sun: "08:00-18:00" },
  member_per_day_max_minutes: 120, peak_hours: "16:00-19:00", peak_advance_hours_for_regular: 1, retention_years: 2,
  no_show_lookback_days: 7, walk_up_max_minutes: 90, heartbeat_seconds: 60, activation_forward_window_minutes: 120,
  activation_cue_window_minutes: 10, qr_lifetime_seconds: 60, roster_window_minutes: 120, device_alert_cooldown_minutes: 60,
  gate_unlock_seconds: 15, gate_access_policy: "active_member", gate_early_entry_minutes: 30, currency_symbol: "R",
};

function notices() {
  const n = (i: number, kind: string, title: string, headline: string, link: string | null, ago: number) => ({
    id: `n${i}`, kind, title, headline, link, subject_user_id: null, created_at: minutesAgo(ago),
    delivery: { state: "sent", sent_at: minutesAgo(ago - 1), finished_at: minutesAgo(ago - 1), recipients: 2 },
  });
  return {
    next_cursor: null,
    items: [
      n(1, "member.registered", "New membership applications", "Lerato Mahlangu applied for membership", "/admin/members", 40),
      n(2, "result.disputed", "A result was disputed", "Liam O'Connor disputed a result on Court 2", "/admin/results", 1260),
      n(3, "device.error", "A court box reported a fault", "The scanner on Court 3 stopped answering", "/admin/monitoring/faults", 30),
    ],
  };
}

const HOOKS = [
  { id: "90000000-0000-4000-8000-000000000001", owner_kind: "Tenant", description: "Clubhouse screen — today's bookings",
    url_template: "https://clubhouse-screen.example.com/hooks/{event}", event_filter: "booking.created,booking.cancelled", enabled: true,
    failure_count: 0, last_success_at: minutesAgo(12), last_failure_at: null, secret: null },
  { id: "90000000-0000-4000-8000-000000000002", owner_kind: "Tenant", description: "League results to the province's site",
    url_template: "https://wp-squash.example.com/api/results", event_filter: "result.confirmed", enabled: true,
    failure_count: 1, last_success_at: minutesAgo(1500), last_failure_at: minutesAgo(400), secret: null },
];

const MEMBER_BASE = `/api/v1/admin/members/${FOCUS_MEMBER}`;

/** Two games the no-show sweep could not settle: nobody checked in, and the member says they played. */
function unsettled() {
  const row = (i: number, who: Person, days: number, hh: number, courtNo: number) => ({
    booking_id: `ub000000-0000-4000-8000-00000000000${i}`, court_id: court(courtNo).id, court_name: `Court ${courtNo}`,
    starts_at: clubAt(days, hh), ends_at: clubAt(days, hh, 45), charged_minutes: 45, member: pub(who), payer: null,
  });
  return { total: 2, lookback_days: 30, timezone: ZONE, next_cursor: null,
    items: [row(1, PEOPLE.liam, -34, 7, 3), row(2, PEOPLE.yusuf, -38, 19, 2)] };
}

/** Every read the admin console makes, answered. */
export function adminRoutes(): ApiRoute[] {
  const adminSession = { ...SESSION_ADMIN };
  return [
    { path: "/api/v1/whoami", body: adminSession },
    { path: "/api/v1/session", body: adminSession },
    { path: "/api/v1/me/profile", body: ADMIN_PROFILE },
    { path: "/api/v1/wallet", body: { balance_minutes: 180, held_minutes: 0, spendable_minutes: 180, held_until: null, entries: [], total_entries: 0, offset: 0, limit: 100 } },
    { method: "POST", path: "/api/v1/wallet/stream-ticket", status: 503, body: { error: "stream_unavailable" } },
    { path: "/api/v1/me/notifications/unread-count", body: { unread_count: 0 } },
    { path: "/api/v1/me/invites", body: { items: [], count: 0, timezone: ZONE } },
    { path: "/api/v1/me/door", body: { doors: true, doors_shut: "none" } },
    { path: "/api/v1/me/play/celebrations", body: { timezone: ZONE, items: [] } },

    { path: "/api/v1/admin/mode", body: { mode: "live", club_name: "Crusaders Squash Club", demo: null } },
    { path: "/api/v1/admin/bookings/unsettled", body: unsettled() },
    { path: "/api/v1/admin/members/", body: MEMBERS },
    { path: "/api/v1/bookings/tb-1", body: thandiGame("tb-1", 2, 17, 30, 3, PEOPLE.megan) },
    { path: "/api/v1/bookings/tb-2", body: thandiGame("tb-2", 5, 7, 0, 1, PEOPLE.zanele) },
    { path: MEMBER_BASE, body: thandiDetail() },
    { path: `${MEMBER_BASE}/play`, body: { ...adminMemberPlay(), sessions_attended: 64, minutes_this_month: 450, minutes_all_time: 3120,
      current_streak_weeks: 9, matches_played: 27, matches_won: 17, matches_lost: 10, open_disputes: 0, badges_earned: 6 } },
    { path: `${MEMBER_BASE}/bookings`, body: { when: "upcoming", items: [memberBooking(1, 2, 17, 30, 3, "booked"), memberBooking(2, 5, 7, 0, 1, "booked")], next_cursor: null } },
    { path: "/api/v1/admin/ledger/", body: ADMIN_LEDGER },
    { path: "/api/v1/admin/monitoring/summary", body: { ...monitoringSummary(), open: { critical: 0, error: 1, warning: 1, info: 1 }, by_device: [],
      last_24h: { opened: 2, resolved: 1 }, worst_offender: { device_code: BOX(2), open: 2 }, generated_at: new Date(NOW_MS).toISOString() } },
    { path: "/api/v1/admin/play/results/disputed/count", body: { count: 2 } },
    { path: "/api/v1/admin/play/results", body: adminResults() },
    { path: "/api/v1/admin/doors/activity", body: { items: [], next_cursor: null, retention_days: 90 } },
    { path: "/api/v1/admin/doors", body: doorsView() },
    { path: "/api/v1/admin/notifications", body: notices() },
    { path: "/api/v1/admin/member-groups", body: groups() },
    { path: "/api/v1/admin/packages", body: adminPackages() },
    { path: "/api/v1/admin/settings/", body: SETTINGS },
    { path: "/api/v1/admin/reports/revenue", body: { from: clubDate(-29), to: TODAY, gross_topups_zar: 18640, reversals_zar: 0, net_zar: 18640,
      gross_topups_minutes: 16800, reversals_minutes: 0, net_minutes: 16800, zar_per_minute_sold: 1.11 } },
    { path: "/api/v1/admin/reports/utilisation", body: { from: clubDate(-29), to: TODAY, by_court: [1, 2, 3, 4].map((n) => ({
      court_id: court(n).id, court_number: n, court_name: `Court ${n}`, slices: [412, 388, 365, 290][n - 1], bookings: [138, 129, 122, 97][n - 1],
      booked_minutes: [6180, 5820, 5475, 4350][n - 1], sold_minutes: [6180, 5820, 5475, 4350][n - 1], kept_minutes: [6000, 5700, 5400, 4300][n - 1] })) } },
    { path: "/api/v1/admin/reports/no-shows", body: { from: clubDate(-29), to: TODAY, total: 486, no_show: 9, no_show_pct: 1.9 } },
    { path: "/api/v1/admin/reports/daily", body: ADMIN_DAILY },
    { path: "/api/v1/admin/control-board", body: controlBoard() },
    { path: "/api/v1/admin/control-board/stream-ticket", method: "POST", body: { ticket: "academy-demo", expires_in_seconds: 60 } },
    { path: "/api/v1/admin/devices/api-key", body: { api_key: "cmk_academy_demo_key", regenerated_at: "2026-09-01T08:30:00Z" } },
    { path: "/api/v1/admin/devices/", body: [...devices(), doorDevice()] },
    { path: "/api/v1/admin/courts/", body: COURTS.map((c) => ({ id: c.id, court_number: c.courtNumber, name: c.name, court_type: "Squash", is_active: true })) },
    { path: "/api/v1/admin/monitoring/errors", body: faults() },
    { path: "/api/v1/admin/changes", body: changes() },
    { path: "/api/v1/admin/schedules", body: schedules() },
    { path: "/api/v1/admin/webhooks/", body: HOOKS },
    { path: "/api/v1/schedule", body: scheduleDay() },
  ];
}

/**
 * The control board's live stream: one snapshot, so the board says it is live. (`serveApi` answers
 * JSON only, so the spec serves this one itself.)
 */
export function controlBoardStream(): { path: string; contentType: string; body: string } {
  return {
    path: "/api/v1/admin/control-board/stream",
    contentType: "text/event-stream",
    body: `event: snapshot\ndata: ${JSON.stringify(controlBoard())}\n\n`,
  };
}

/**
 * Reads whose answer depends on the query string, which `serveApi`'s prefix table cannot see:
 * the members list by `status`, and the ledger by `userId`.
 */
export function queryRoutes(): { path: string; answer: (q: URLSearchParams) => unknown }[] {
  return [
    {
      path: "/api/v1/admin/members/",
      answer: (q) => (q.get("status") ? MEMBERS.filter((m) => String(m.status).toLowerCase() === q.get("status")!.toLowerCase()) : MEMBERS),
    },
    {
      path: "/api/v1/admin/ledger/",
      answer: (q) => {
        const who = q.get("userId");
        if (who === PEOPLE.thandi.user_id) return THANDI_ENTRIES;
        return who ? ADMIN_LEDGER.filter((r) => r.subjectUserId === who) : ADMIN_LEDGER;
      },
    },
  ];
}
