/**
 * What someone typed to "Ask the club", turned into one of the club's actions.
 *
 * The product would put a language model in front of these same intents; the prototype recognises
 * a fixed, generous set of phrasings so it behaves the same on every visit. Whatever it cannot
 * place is `unknown`, and the conversation answers that with suggestions rather than a guess —
 * an action that moves minutes is never taken from text alone, only from a card's button.
 */

export type Intent =
  | { kind: "book"; day?: number; hour?: number; minute?: number; slices: number; withIds: string[]; forId?: string; courtId?: number }
  | { kind: "wallet" }
  | { kind: "games" }
  | { kind: "code" }
  | { kind: "door" }
  | { kind: "invites" }
  | { kind: "notices" }
  | { kind: "result"; opponentId?: string; games?: [number, number] }
  | { kind: "stats" }
  | { kind: "profile" }
  | { kind: "howto" }
  | { kind: "applicants" }
  | { kind: "member"; memberId?: string }
  | { kind: "groups" }
  | { kind: "lights"; courtId?: number; on?: boolean }
  | { kind: "courts" }
  | { kind: "faults" }
  | { kind: "doors"; state?: "open" | "shut" }
  | { kind: "sell"; memberId?: string; packageId?: string }
  | { kind: "adjust"; memberId?: string; minutes?: number; reason?: string }
  | { kind: "books" }
  | { kind: "record" }
  | { kind: "settings"; key?: "lateCancelPct" | "lateWindowMinutes" | "horizonDays" | "graceMinutes"; value?: number }
  | { kind: "disputes" }
  | { kind: "help" }
  | { kind: "unknown" };

export interface Who { id: string; name: string }

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const NUMBER_WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };

function dayStart(t: number): number {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** "tomorrow", "tonight", "thursday" → the start of that day. */
export function parseDay(text: string, now: number): number | undefined {
  const s = text.toLowerCase();
  if (/\b(today|tonight|this evening|later)\b/.test(s)) return dayStart(now);
  if (/\btomorrow\b/.test(s)) return dayStart(now) + 86_400_000;
  const today = new Date(now).getDay();
  for (let i = 0; i < 7; i++) {
    const name = WEEKDAYS[i];
    if (new RegExp(`\\b(${name}|${name.slice(0, 3)})\\b`).test(s)) {
      const ahead = (i - today + 7) % 7 || 7;
      return dayStart(now) + ahead * 86_400_000;
    }
  }
  return undefined;
}

/** "6pm", "18:00", "18h30", "at 6", "half past six" → hour and minute (an unqualified 1–7 is the evening). */
export function parseTime(text: string): { hour: number; minute: number } | undefined {
  const s = text.toLowerCase().replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/g, (w) => String(NUMBER_WORDS[w]));
  const half = s.match(/\bhalf past (\d{1,2})\b/);
  if (half) return evening(Number(half[1]), 30, "");
  const m = s.match(/\b(\d{1,2})(?:[:h](\d{2}))?\s*(am|pm)\b/) ?? s.match(/\b(\d{1,2})[:h](\d{2})\b/) ?? s.match(/\bat (\d{1,2})\b/);
  if (!m) return undefined;
  return evening(Number(m[1]), m[2] ? Number(m[2]) : 0, m[3] ?? "");
}

function evening(h: number, minute: number, ampm: string): { hour: number; minute: number } | undefined {
  let hour = h;
  if (ampm === "pm" && hour < 12) hour += 12;
  else if (ampm === "am" && hour === 12) hour = 0;
  else if (!ampm && hour >= 1 && hour <= 7) hour += 12;
  if (hour > 23 || minute > 59) return undefined;
  return { hour, minute };
}

/** Members named in the text, by first name or full name. */
export function namesIn(text: string, people: Who[]): string[] {
  const s = text.toLowerCase();
  return people
    .filter((p) => {
      const first = p.name.split(" ")[0].toLowerCase();
      return new RegExp(`\\b${first}\\b`).test(s) || s.includes(p.name.toLowerCase());
    })
    .map((p) => p.id);
}

function courtIn(text: string): number | undefined {
  const m = text.toLowerCase().replace(/\b(one|two|three)\b/g, (w) => String(NUMBER_WORDS[w])).match(/\bcourt\s*(\d)\b/);
  return m ? Number(m[1]) : undefined;
}

function score(text: string): [number, number] | undefined {
  const m = text.match(/\b([0-3])\s*[-–:]\s*([0-3])\b/) ?? text.match(/\b([0-3]) to ([0-3])\b/);
  return m ? [Number(m[1]), Number(m[2])] : undefined;
}

export function parse(text: string, now: number, people: Who[], role: "player" | "admin"): Intent {
  const s = text.toLowerCase().trim();
  if (!s) return { kind: "unknown" };
  const named = namesIn(s, people);
  const court = courtIn(s);

  // Administrator phrasings first: "for Aisha", "sell", "approve", "lights".
  if (role === "admin") {
    const give = s.match(/\b(give|add|take back|take|remove|refund)\b.*?(\d+)\s*min/);
    if (give) {
      const sign = /take|remove/.test(give[1]) ? -1 : 1;
      const why = s.match(/\b(?:for|because)\s+(?!\w+ (?:minutes|min)\b)(.+)$/);
      return { kind: "adjust", memberId: named[0], minutes: sign * Number(give[2]), reason: why?.[1] };
    }
    if (/\b(applicant|applications?|waiting|approve|pending|new members?)\b/.test(s)) return { kind: "applicants" };
    if (/\b(dispute|disputed|contested)\b/.test(s)) return { kind: "disputes" };
    if (/\b(fault|faults|broken|offline|problem)\b/.test(s)) return { kind: "faults" };
    if (/\blights?\b/.test(s)) return { kind: "lights", courtId: court, on: /\boff\b/.test(s) ? false : /\bon\b/.test(s) ? true : undefined };
    if (/\b(door|doors)\b/.test(s)) return { kind: "doors", state: /\b(shut|close|lock)\b/.test(s) ? "shut" : /\b(reopen|open|unlock)\b/.test(s) ? "open" : undefined };
    if (/\bsell\b/.test(s)) return { kind: "sell", memberId: named[0], packageId: /\b20\b|twenty/.test(s) ? "twenty" : /\b10\b|ten/.test(s) ? "ten" : /single|one game/.test(s) ? "single" : undefined };
    if (/\b(change record|what changed|changes|log|audit|history of)\b/.test(s)) return { kind: "record" };
    if (/\b(setting|settings|penalty|window|ahead|grace)\b/.test(s)) {
      const v = s.match(/(\d+)/);
      const key = /penalty|%/.test(s) ? "lateCancelPct" : /window/.test(s) ? "lateWindowMinutes" : /ahead|horizon/.test(s) ? "horizonDays" : /grace/.test(s) ? "graceMinutes" : undefined;
      return { kind: "settings", key, value: v && key ? Number(v[1]) : undefined };
    }
    if (/\b(transactions?|report|reports|busy|revenue|export|takings)\b/.test(s)) return { kind: "books" };
    if (/\bgroups?\b/.test(s)) return { kind: "groups" };
    if (/\b(courts|hide|close court|open court)\b/.test(s) && !/\bbook\b/.test(s)) return { kind: "courts" };
    if (/\bbook\b/.test(s) && /\bfor\b/.test(s) && named.length) {
      const t = parseTime(s);
      return { kind: "book", day: parseDay(s, now), hour: t?.hour, minute: t?.minute, slices: slicesIn(s), withIds: [], forId: named[0], courtId: court };
    }
    if (/\b(find|member|look up|who is|open)\b/.test(s) && named.length) return { kind: "member", memberId: named[0] };
    if (named.length && s.split(/\s+/).length <= 3) return { kind: "member", memberId: named[0] };
  }

  if (/\b(beat|lost|won|result|score)\b/.test(s)) {
    const g = score(s);
    const games: [number, number] | undefined = g && /\blost\b/.test(s) && g[0] > g[1] ? [g[1], g[0]] : g;
    return { kind: "result", opponentId: named[0], games };
  }
  if (/\b(how am i|my stats|my record|how is my game|streak|badges?)\b/.test(s)) return { kind: "stats" };
  if (/\b(code|qr|pin|lights?|check ?in|at the court)\b/.test(s)) return { kind: "code" };
  if (/\b(door|let me in|get in)\b/.test(s)) return { kind: "door" };
  if (/\b(invite|invites|invited)\b/.test(s)) return { kind: "invites" };
  if (/\b(notification|notifications|news|messages?)\b/.test(s)) return { kind: "notices" };
  if (/\b(cancel|my games|my bookings|upcoming|when am i playing|next game)\b/.test(s)) return { kind: "games" };
  if (/\b(book|play|court|game|slot)\b/.test(s) || parseTime(s) || parseDay(s, now) !== undefined) {
    const t = parseTime(s);
    return { kind: "book", day: parseDay(s, now), hour: t?.hour, minute: t?.minute, slices: slicesIn(s), withIds: named, courtId: court };
  }
  if (/\b(minutes|balance|wallet|top ?up|buy|package|money|spent|activity)\b/.test(s)) return { kind: "wallet" };
  if (/\b(profile|photo|password|passkey|account|my details)\b/.test(s)) return { kind: "profile" };
  if (/\b(how does|how it works|explain|rules)\b/.test(s)) return { kind: "howto" };
  if (/\b(help|what can you|options|menu)\b/.test(s)) return { kind: "help" };
  return { kind: "unknown" };
}

function slicesIn(s: string): number {
  if (/\b(90|ninety)\s*min|\bdouble\b|hour and a half|two slots|2 slots/.test(s)) return 2;
  if (/\b(135)\s*min|three slots|3 slots|triple/.test(s)) return 3;
  return 1;
}
