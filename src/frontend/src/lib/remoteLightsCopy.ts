import { clubClock } from "./clubClock";
import { unsureWords } from "./lostReplyCopy";
import type { UnsureWords } from "./lostReply";
import type { ControlBoardRemoteCommand } from "./adminApi";

/**
 * Every sentence the Control board says about switching a court from the console
 * (`docs/specs/device-api.md` §15).
 *
 * <p>
 * <b>The box is pull-only, so a press is a request, not a switch.</b> The API records the command
 * and the box acts on it at its next call-in (≤ one heartbeat, about 15 seconds). Every line here
 * keeps those two apart: "Sent" until the box says what it did, "confirmed" only when it has, and
 * the two ways it can fail to — it never answered, or a new game had started — said as such.
 * </p>
 *
 * Pure functions and constants, no JSX — the `monitoringCopy` discipline.
 */

/** The presets offered beside the minutes field, and its default. */
export const SWITCH_ON_PRESETS = [15, 30, 45, 60] as const;
export const SWITCH_ON_DEFAULT_MINUTES = 30;
/**
 * The field's bounds. The upper one is the API's (`remote.max_minutes`, the club's walk-up cap under
 * the relay cap); {@link SWITCH_ON_FALLBACK_MAX_MINUTES} is used only when an older API sends none.
 */
export const SWITCH_ON_MIN_MINUTES = 1;
export const SWITCH_ON_FALLBACK_MAX_MINUTES = 90;

/** The dialog's upper bound: the API's when it sent a usable one, else the fallback. */
export function switchOnMaxMinutes(maxMinutes: number | null | undefined): number {
  return typeof maxMinutes === "number" && Number.isInteger(maxMinutes) && maxMinutes >= SWITCH_ON_MIN_MINUTES
    ? maxMinutes
    : SWITCH_ON_FALLBACK_MAX_MINUTES;
}

export const REMOTE_COPY = {
  switchOn: "Switch on…",
  switchOff: "Switch off…",
  onTitle: (court: string) => `Switch on ${court}?`,
  onDescription: "Free — nobody is charged. The box picks it up when it next calls in, within about 15 seconds.",
  onConfirm: "Switch on",
  offTitle: (court: string) => `Switch off ${court}?`,
  offConfirm: "Switch off",
  offCancel: "Keep it on",
  minutesLabel: "For how long",
  minutesPresets: "Minutes",
  minutesField: (max: number) => `Minutes (${SWITCH_ON_MIN_MINUTES}–${max})`,
  minutesHelp: (max: number) => `Between ${SWITCH_ON_MIN_MINUTES} and ${max} minutes, from now.`,
  minutesMissing: (max: number) => `Say how long — a whole number of minutes from ${SWITCH_ON_MIN_MINUTES} to ${max}.`,
  reasonLabel: "Why?",
  reasonHelp: "Kept with the switch on the club's change record, and shown on the court's tile.",
  onPlaceholder: "Coaching session, court check, a member's scanner trouble…",
  offPlaceholder: "Nobody on court, game finished early…",
  reasonMissing: "Say why — it is kept on the club's change record and shown on the court's tile.",
  noRefund: "No minutes are refunded automatically.",
  memberRecord: (name: string) => `Open ${name}'s record`,
  onAction: "switch the court on",
  offAction: "switch the court off",
} as const;

/**
 * "Thandi Mokoena is playing, with 24 minutes left." — the switch-off dialog's description, from
 * what the tile already holds. Each half is dropped rather than guessed when the tile does not have it.
 */
export function offDescription(who: string | null, minutesLeft: number | null): string {
  const left = minutesLeft === null ? "" : minutesLeft === 1 ? ", with 1 minute left" : `, with ${minutesLeft} minutes left`;
  const playing = who ? `${who} is playing${left}.` : minutesLeft === null ? "" : `The game in play has ${minutesLeft === 1 ? "1 minute" : `${minutesLeft} minutes`} left.`;
  const rest = "The box switches the lights off when it next calls in, within about 15 seconds, and the booking ends.";
  return playing ? `${playing} ${rest}` : rest;
}

/**
 * The refusals the two routes answer, worded (`device-api.md` §15.1–15.2). `would_overlap` carries
 * `fits_minutes` and is said by {@link wouldOverlap}.
 */
export const REMOTE_REFUSALS: Record<string, string> = {
  court_in_use: "Somebody has this court right now, so it can't be switched on from here — it is theirs.",
  court_not_on_device: "No box the club has acknowledged drives this court, so there is nothing to switch it.",
  restore_disabled: "The club has relay restore switched off in Settings, so the box would never light it.",
  box_cannot_switch_off: "This court's box can't be switched off from here — its firmware does not take the command."
    + " Use the OFF button at the box, or the wall.",
  already_off: "The court is already off — on the club's record and by the box's last report.",
  court_inactive: "This court is deactivated in Settings, so it can't be switched on from here.",
};

/**
 * Why a tile offers no switch: the read model's `cannot_reason` is the endpoint's own refusal code
 * (§15), said in the same words the refusal itself would be. A code this build does not know is
 * said generically rather than shown raw.
 */
export function cannotSwitchLine(code: string | null | undefined): string | null {
  if (!code) return null;
  return REMOTE_REFUSALS[code] ?? "This court can't be switched from here right now.";
}

export function wouldOverlap(fits: number | null): string {
  if (fits === null || fits < 1) return "A booking starts inside that time. Choose fewer minutes.";
  return `A booking starts inside that time — ${fits === 1 ? "1 minute fits" : `${fits} minutes fit`} before it.`;
}

/** A lost reply's two sentences, per switch (`lib/lostReply`): read back from the board itself. */
export function remoteUnsure(kind: "on" | "off", court: string): UnsureWords {
  const verb = kind === "on" ? "on" : "off";
  return unsureWords(`no switch ${verb} was recorded for ${court}`, `${court} was switched ${verb}`, "the board");
}

/** What the tile says about the last switch, by its state. Who and why are said apart. */
export function remoteStateLine(last: ControlBoardRemoteCommand, confirmedAt: string | null, timezone: string | undefined): string {
  switch (last.state) {
    case "sent":
      return "Sent — waiting for the box.";
    case "confirmed": {
      const verb = last.kind === "on" ? "Switched on" : "Switched off";
      return confirmedAt
        ? `${verb} — confirmed by the box at ${clubClock(confirmedAt, timezone)}.`
        : `${verb} — confirmed by the box.`;
    }
    case "not_confirmed":
      return "The box did not confirm — check the court.";
    case "stale":
      return "Not switched: a new game had started.";
  }
}

/** "Dean Martin at 19:24 · Coaching session" — who pressed it, when, and why. */
export function remoteWhoLine(last: ControlBoardRemoteCommand, timezone: string | undefined): string {
  const verb = last.kind === "on" ? "On" : "Off";
  return `${verb} by ${last.issued_by_name} at ${clubClock(last.issued_at, timezone)} · ${last.reason}`;
}
