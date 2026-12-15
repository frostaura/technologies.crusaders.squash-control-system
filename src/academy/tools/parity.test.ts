import { describe, expect, it } from "vitest";
import type { Flow } from "../src/content/types.ts";
import { appRoutes, missingQuotes, prepareCorpus, routeMatches, uncoveredRoutes } from "./parity.ts";

const flow = (over: Partial<Flow>): Flow => ({
  id: "PLY-01", title: "T", path: "players", section: "S", who: "", startsAt: "", needs: "", level: "Core",
  learnFirst: [], whatYouLearn: "", steps: [{ text: "x", items: [] }], workedWhen: "", variations: [], where: "",
  source: { file: "f.md", line: 1 }, ...over,
});
const NONE = { routes: [], quotes: [] };

describe("every screen is taught", () => {
  const app = `
    <Route path="/" element={<HomePage />} />
    <Route path="/bookings/:bookingId" element={<RequireAuth><Lazy><BookingDetailPage /></Lazy></RequireAuth>} />
    <Route path="/schedule" element={<RedirectKeepingQuery to="/bookings" />} />
    <Route path="/reports" element={<RequireAuth><ReportsRedirect /></RequireAuth>} />
    <Route path="/dev/primitives" element={<DevPrimitives />} />
    <Route path="*" element={<NotFoundPage />} />`;

  it("lists the app's pages, never its redirects, the dev gallery or the catch-all", () => {
    expect(appRoutes(app)).toEqual(["/", "/bookings/:bookingId"]);
  });

  it("matches a parameter against a placeholder or a real value, whole segments only", () => {
    expect(routeMatches("/bookings/:bookingId", "/bookings/{id}")).toBe(true);
    expect(routeMatches("/bookings/:bookingId", "/bookings/abc/")).toBe(true);
    expect(routeMatches("/bookings/:bookingId", "/bookings")).toBe(false);
    expect(routeMatches("/bookings/:bookingId", "/bookings/a/b")).toBe(false);
  });

  it("fails a screen no lesson names, unless it is exempted with a reason", () => {
    const flows = [flow({ startsAt: "Home (`/`)", where: "`GET /api/v1/bookings/{id}`" })];
    expect(uncoveredRoutes(["/", "/bookings/:bookingId"], flows, NONE)).toEqual(["/bookings/:bookingId"]);
    expect(uncoveredRoutes(["/", "/bookings/:bookingId"], [flow({ steps: [{ text: "Open `/bookings/{id}`.", items: [] }] }), ...flows], NONE)).toEqual([]);
    expect(uncoveredRoutes(["/bookings/:bookingId"], flows, { routes: [{ route: "/bookings/:bookingId", reason: "r" }], quotes: [] })).toEqual([]);
  });
});

describe("every quoted word is real", () => {
  const corpus = prepareCorpus([
    `export const A = "Please add a photo of yourself — the club uses it, "\n  + "so it can’t be sent without one.";`,
    "// a comment with a stray ` backtick\nconst free = (b: string) => `Cancelling now is free — every minute goes back to ${b ? `${b}'s` : \"your\"} balance.`;",
    "<p>{n} minutes added to your wallet.</p>",
    "const a = `Hello ${x}. ` + \"As an admin you see it.\";\nconst b = (n: number) => `${n} slots can't be booked and are left out.`;",
  ]);
  const check = (q: string) => missingQuotes([flow({ steps: [{ text: `See **"${q}"**.`, items: [] }] })], corpus, NONE);

  it("finds a sentence joined across a concatenation, with typographic quotes folded", () => {
    expect(check("Please add a photo of yourself — the club uses it, so it can't be sent without one.")).toEqual([]);
  });

  it("finds a template sentence with its values filled in", () => {
    expect(check("Cancelling now is free — every minute goes back to your balance.")).toEqual([]);
    expect(check("30 minutes added to your wallet.")).toEqual([]);
  });

  it("accepts a template whose last value is empty", () => {
    const c = prepareCorpus(["const t = (x: string, y: string) => `Peak hours are kept for ${x}${y}`;"]);
    expect(missingQuotes([flow({ whatYouLearn: '**"Peak hours are kept for members"**' })], c, NONE)).toEqual([]);
  });

  it("keeps pairing templates after a template joined to a plain string", () => {
    expect(check("2 slots can't be booked and are left out.")).toEqual([]);
  });

  it("refuses words the app does not say", () => {
    expect(check("Cancelling now costs nothing — every minute goes back to your balance.")).toHaveLength(1);
    expect(check("Your court is booked.")).toEqual([{ flow: "PLY-01", quote: "Your court is booked." }]);
  });

  it("accepts an exempted quote", () => {
    expect(missingQuotes([flow({ whatYouLearn: '**"SCAN YOUR QR CODE"**' })], corpus, { routes: [], quotes: [{ quote: "SCAN YOUR QR CODE", reason: "firmware" }] })).toEqual([]);
  });
});
