import { describe, expect, it } from "vitest";
import {
  REMOTE_REFUSALS, offDescription, remoteStateLine, remoteUnsure, remoteWhoLine, wouldOverlap,
} from "./remoteLightsCopy";
import type { ControlBoardRemoteCommand } from "./adminApi";

const CLUB = "Africa/Johannesburg";
const last = (over: Partial<ControlBoardRemoteCommand> = {}): ControlBoardRemoteCommand => ({
  kind: "on", issued_at: "2026-09-22T16:00:31Z", issued_by_name: "Dean Martin", reason: "Coaching session", state: "sent", ...over,
});

describe("the remote switch's words (device-api.md §15)", () => {
  it("says each state of a command, and 'confirmed' only with the box's word", () => {
    expect(remoteStateLine(last(), null, CLUB)).toBe("Sent — waiting for the box.");
    expect(remoteStateLine(last({ state: "confirmed" }), "2026-09-22T16:01:10Z", CLUB)).toBe("Switched on — confirmed by the box at 18:01.");
    expect(remoteStateLine(last({ kind: "off", state: "confirmed" }), null, CLUB)).toBe("Switched off — confirmed by the box.");
    expect(remoteStateLine(last({ state: "not_confirmed" }), null, CLUB)).toBe("The box did not confirm — check the court.");
    expect(remoteStateLine(last({ kind: "off", state: "stale" }), null, CLUB)).toBe("Not switched: a new game had started.");
  });

  it("says who pressed it, when, in the club's clock, and why", () => {
    expect(remoteWhoLine(last(), CLUB)).toBe("On by Dean Martin at 18:00 · Coaching session");
    expect(remoteWhoLine(last({ kind: "off", reason: "Nobody on court" }), CLUB)).toBe("Off by Dean Martin at 18:00 · Nobody on court");
  });

  it("names who is playing and the minutes left, dropping what it does not know rather than guessing", () => {
    expect(offDescription("Thandi Mokoena", 24)).toMatch(/^Thandi Mokoena is playing, with 24 minutes left\. The box switches/);
    expect(offDescription("Thandi Mokoena", 1)).toContain("with 1 minute left.");
    expect(offDescription("Thandi Mokoena", null)).toMatch(/^Thandi Mokoena is playing\. /);
    expect(offDescription(null, 12)).toMatch(/^The game in play has 12 minutes left\. /);
    expect(offDescription(null, null)).toMatch(/^The box switches the lights off/);
    expect(offDescription(null, null)).toContain("within about 15 seconds");
  });

  it("words every refusal the two routes answer", () => {
    for (const code of ["court_in_use", "court_not_on_device", "restore_disabled", "box_cannot_switch_off", "already_off"]) {
      expect(REMOTE_REFUSALS[code], code).toMatch(/\.$/);
    }
    expect(wouldOverlap(20)).toBe("A booking starts inside that time — 20 minutes fit before it.");
    expect(wouldOverlap(1)).toBe("A booking starts inside that time — 1 minute fits before it.");
    expect(wouldOverlap(null)).toBe("A booking starts inside that time. Choose fewer minutes.");
    expect(wouldOverlap(0)).toBe("A booking starts inside that time. Choose fewer minutes.");
  });

  it("says a lost reply as unknown, never as 'didn't go through'", () => {
    const words = remoteUnsure("off", "Court 2");
    expect(words.checked).toContain("no switch off was recorded for Court 2");
    expect(words.unchecked).toContain("whether Court 2 was switched off");
    expect(words.unchecked).toContain("Refresh the board");
  });
});
