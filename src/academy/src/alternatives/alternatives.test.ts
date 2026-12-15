import { describe, expect, it } from "vitest";
import { CAPABILITIES, CONCEPTS } from "./catalog";
import { act, balance, bookingEnd, freeSlots, myGames, seed, type Club } from "./club";
import { parse, parseDay, parseTime } from "./intent";
import players from "../../../../docs/academy/players.md?raw";
import admins from "../../../../docs/academy/admins.md?raw";

const lessons = [players, admins].flatMap((md) => [...md.matchAll(/^### ((?:PLY|ADM)-\d+)/gm)].map((m) => m[1]));

// A fixed Tuesday at 15:10 local time, so the seed's "later today" is a real evening.
const NOW = new Date(2026, 11, 15, 15, 10).getTime();
const ok = (club: Club, ...as: Parameters<typeof act>[1][]): Club =>
  as.reduce((c, a) => {
    const out = act(c, a);
    if (!out.ok) throw new Error(out.said);
    return out.club;
  }, club);

describe("the alternatives answer for every capability", () => {
  it("every lesson in the academy is named by a capability, so a new one cannot be left out", () => {
    const named = new Set(CAPABILITIES.flatMap((c) => c.flows));
    expect(lessons.length).toBeGreaterThan(40);
    expect(lessons.filter((id) => !named.has(id))).toEqual([]);
    expect([...named].filter((id) => !lessons.includes(id))).toEqual([]);
  });

  it("there are at least three concepts, and each says how it does every capability", () => {
    expect(CONCEPTS.length).toBeGreaterThanOrEqual(3);
    for (const c of CONCEPTS) {
      expect(Object.keys(c.how).sort(), c.id).toEqual(CAPABILITIES.map((x) => x.id).sort());
      expect(Object.values(c.how).filter((h) => h.live).length, c.id).toBeGreaterThan(CAPABILITIES.length / 2);
    }
  });
});

describe("the pretend club keeps the product's rules", () => {
  it("a booking costs exactly its playing minutes, charged when it is made", () => {
    const club = seed(NOW);
    const before = balance(club, "me");
    const slot = freeSlots(club, NOW, { slices: 2 })[0];
    const after = ok(club, { type: "book", courtId: slot.courtId, start: slot.start, slices: 2 });
    expect(balance(after, "me")).toBe(before - 90);
  });

  it("refuses a booking the wallet cannot pay, and says the numbers", () => {
    const club = seed(NOW);
    const drained = ok(club, { type: "adjust", memberId: "me", minutes: -balance(club, "me"), reason: "test" });
    const slot = freeSlots(drained, NOW)[0];
    const out = act(drained, { type: "book", courtId: slot.courtId, start: slot.start, slices: 1 });
    expect(out.ok).toBe(false);
    expect(out.said).toContain("45 minutes");
  });

  it("refunds in full outside the window, less a whole-minute penalty inside it", () => {
    const club = seed(NOW);
    const far = freeSlots(club, NOW + 2 * 86_400_000)[0];
    const booked = ok(club, { type: "book", courtId: far.courtId, start: far.start, slices: 1 });
    const id = booked.bookings.at(-1)!.id;
    expect(balance(ok(booked, { type: "cancel", bookingId: id }), "me")).toBe(balance(club, "me"));

    const mine = myGames(club, "me")[0];
    const late = ok(club, { type: "time", to: mine.start - 30 * 60_000 }, { type: "cancel", bookingId: mine.id });
    expect(balance(late, "me")).toBe(balance(club, "me") + 45 - Math.floor((45 * 30) / 100));
  });

  it("gives nothing back once the lights have been on", () => {
    const club = seed(NOW);
    const mine = myGames(club, "me")[0];
    const played = ok(club, { type: "time", to: mine.start + 60_000 }, { type: "scan", bookingId: mine.id });
    expect(played.courts.find((c) => c.id === mine.courtId)!.lit).toBe(true);
    const out = act(played, { type: "cancel", bookingId: mine.id });
    expect(out.ok).toBe(false);
  });

  it("a scan with no game on that court keeps the lights off", () => {
    const out = act(seed(NOW), { type: "scan", courtId: 3 });
    expect(out.ok).toBe(false);
  });

  it("an accepted invite moves the share from the partner to the organiser", () => {
    const club = seed(NOW);
    const jo = balance(club, "jo");
    const after = ok(club, { type: "answer-invite", bookingId: "b-invite", accept: true });
    expect(balance(after, "me")).toBe(balance(club, "me") - 22);
    expect(balance(after, "jo")).toBe(jo + 22);
  });

  it("the desk's money and decisions land on the change record", () => {
    const club = ok(seed(NOW),
      { type: "approve", memberId: "lerato" },
      { type: "buy", packageId: "ten", forId: "aisha" },
      { type: "adjust", memberId: "sam", minutes: 45, reason: "light failed" });
    expect(club.changes.slice(0, 3).map((c) => c.text)).toEqual([
      "Gave 45 minutes to Sam Pillay: light failed",
      "Sold 10-game pack to Aisha Khan at the desk for R500.00",
      "Approved Lerato Dlamini",
    ]);
    expect(act(club, { type: "reject", memberId: "mike", reason: " " }).ok).toBe(false);
  });

  it("a member's discount is the lowest among their groups that set one", () => {
    const club = ok(seed(NOW), { type: "group", memberId: "me", groupId: "senior", inGroup: true });
    const out = act(club, { type: "buy", packageId: "ten" });
    expect(out.said).toContain("R425.00"); // league 15% beats nothing, and is lower than seniors' 25%
  });

  it("a fault blocks remote lights until it is resolved", () => {
    const club = seed(NOW);
    expect(act(club, { type: "lights", courtId: 3, on: true }).ok).toBe(false);
    const fixed = ok(club, { type: "resolve-fault", faultId: "f1" }, { type: "lights", courtId: 3, on: true });
    expect(fixed.courts.find((c) => c.id === 3)!.lit).toBe(true);
  });

  it("a game never overlaps another on the same court", () => {
    const club = seed(NOW);
    const b = club.bookings.find((x) => x.id === "b-aisha")!;
    expect(act(club, { type: "book", courtId: b.courtId, start: b.start + 45 * 60_000, slices: 1 }).ok).toBe(false);
    expect(bookingEnd(b) - b.start).toBe(90 * 60_000);
  });
});

describe("Ask the club understands plain requests", () => {
  const people = seed(NOW).members.map((m) => ({ id: m.id, name: m.name }));

  it("reads days and times the way people say them", () => {
    expect(parseDay("tomorrow", NOW)).toBe(new Date(2026, 11, 16).getTime());
    expect(parseDay("thursday", NOW)).toBe(new Date(2026, 11, 17).getTime());
    expect(parseDay("tuesday", NOW)).toBe(new Date(2026, 11, 22).getTime()); // today is Tuesday: next week's
    expect(parseTime("at 6")).toEqual({ hour: 18, minute: 0 });
    expect(parseTime("6:30am")).toEqual({ hour: 6, minute: 30 });
    expect(parseTime("18h45")).toEqual({ hour: 18, minute: 45 });
    expect(parseTime("half past six")).toEqual({ hour: 18, minute: 30 });
  });

  it("turns a booking request into a booking intent with partners", () => {
    expect(parse("Book me a court tomorrow at 6 with Sam for 90 minutes", NOW, people, "player")).toEqual({
      kind: "book", day: new Date(2026, 11, 16).getTime(), hour: 18, minute: 0, slices: 2, withIds: ["sam"], courtId: undefined,
    });
  });

  it("knows the player's everyday questions", () => {
    expect(parse("how many minutes do I have?", NOW, people, "player").kind).toBe("wallet");
    expect(parse("my code", NOW, people, "player").kind).toBe("code");
    expect(parse("cancel my game", NOW, people, "player").kind).toBe("games");
    expect(parse("I beat Sam 3-1", NOW, people, "player")).toEqual({ kind: "result", opponentId: "sam", games: [3, 1] });
    expect(parse("I lost to Sam 3-2", NOW, people, "player")).toEqual({ kind: "result", opponentId: "sam", games: [2, 3] });
    expect(parse("let me in the door", NOW, people, "player").kind).toBe("door");
    expect(parse("bananas", NOW, people, "player").kind).toBe("unknown");
  });

  it("knows the administrator's", () => {
    expect(parse("who's waiting?", NOW, people, "admin").kind).toBe("applicants");
    expect(parse("lights off court 1", NOW, people, "admin")).toEqual({ kind: "lights", courtId: 1, on: false });
    expect(parse("shut the front door", NOW, people, "admin")).toEqual({ kind: "doors", state: "shut" });
    expect(parse("sell Aisha a 10-game pack", NOW, people, "admin")).toEqual({ kind: "sell", memberId: "aisha", packageId: "ten" });
    expect(parse("give Sam 45 minutes for the broken light", NOW, people, "admin")).toEqual({ kind: "adjust", memberId: "sam", minutes: 45, reason: "the broken light" });
    expect(parse("set the late-cancel penalty to 25%", NOW, people, "admin")).toEqual({ kind: "settings", key: "lateCancelPct", value: 25 });
    expect(parse("find Pieter", NOW, people, "admin")).toEqual({ kind: "member", memberId: "pieter" });
    expect(parse("book Court 1 tomorrow 6pm for Aisha", NOW, people, "admin")).toMatchObject({ kind: "book", forId: "aisha", courtId: 1, hour: 18 });
  });
});
