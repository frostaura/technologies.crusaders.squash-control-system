import { describe, expect, it } from "vitest";
import { crossCheck, parseFlows } from "./parse-flows.ts";
import { parseShotList } from "./shot-list.ts";

const GOOD = `# Players

You will learn to book.

## Joining the club

Start here.

### PLY-01 Sign in
- **Who:** a member
- **Starts at:** Sign in (\`/login\`)
- **Needs:** nothing
- **Level:** Foundation
- **Learn first:** none
- **What you learn:** your email and password open the app.
- **Screen:** \`m-login\`
- **Steps:**
  1. You type your **"Email"**.
  2. You press **"Sign in"**. The app shows
     your bookings.
     - On a phone it opens **"My code"**.
- **You know it worked when:** the header shows your name.
- **Variations and refusals:**
  - Wrong password: **"That did not work"**.
  - Locked out after five tries.
- **Where:** \`pages/Login.tsx\`, \`POST /api/v1/auth/login\`

---

### PLY-02 Book a court
- **Who:** a member
- **Starts at:** Bookings
- **Level:** Core
- **Learn first:** PLY-01
- **What you learn:** a booking costs its minutes.
- **Steps:**
  1. Tap a free slot.
- **You know it worked when:** the slot is yours.
- **Variations and refusals:** none
`;

describe("parseFlows", () => {
  const r = parseFlows(GOOD, "players.md", "players");

  it("reads a whole file without complaint", () => {
    expect(r.errors).toEqual([]);
    expect(r.path.title).toBe("Players");
    expect(r.path.intro).toBe("You will learn to book.");
    expect(r.path.sections).toEqual([{ title: "Joining the club", lede: "Start here.", flowIds: ["PLY-01", "PLY-02"] }]);
  });

  it("reads every field of a flow, joining wrapped lines", () => {
    const f = r.flows[0];
    expect(f).toMatchObject({ id: "PLY-01", title: "Sign in", level: "Foundation", learnFirst: [], screen: "m-login", needs: "nothing" });
    expect(f.steps).toEqual([
      { text: 'You type your **"Email"**.', items: [] },
      { text: 'You press **"Sign in"**. The app shows your bookings.', items: ['On a phone it opens **"My code"**.'] },
    ]);
    expect(f.variations).toEqual(['Wrong password: **"That did not work"**.', "Locked out after five tries."]);
    expect(f.source).toEqual({ file: "players.md", line: 9 });
  });

  it("reads a one-line variations list and learn-first ids", () => {
    expect(r.flows[1].learnFirst).toEqual(["PLY-01"]);
    expect(r.flows[1].variations).toEqual(["none"]);
    expect(r.flows[1].screen).toBeUndefined();
  });

  it("names a missing field, a bad level and an unreadable line, with the line", () => {
    const bad = parseFlows(`# P\n\n## S\n\n### PLY-01 T\n- **Who:** x\n- **Level:** Expert\n- **Steps:**\n  1. a\nstray words\n`, "p.md", "players");
    expect(bad.errors).toEqual(expect.arrayContaining([
      expect.stringMatching(/^p\.md:5 PLY-01: missing "Starts at"/),
      expect.stringMatching(/level "Expert"/),
      expect.stringMatching(/^p\.md:10 PLY-01: cannot read this line/),
    ]));
  });

  it("refuses a flow with no numbered step", () => {
    const bad = parseFlows(`# P\n\n## S\n\n### PLY-01 T\n- **Steps:**\n`, "p.md", "players");
    expect(bad.errors.some((e) => e.includes('"Steps" has no numbered step'))).toBe(true);
  });
});

describe("crossCheck", () => {
  const r = parseFlows(GOOD, "players.md", "players");

  it("accepts known screens and earlier learn-first ids", () => {
    expect(crossCheck(r.flows, new Set(["m-login"]))).toEqual([]);
  });

  it("refuses an unknown screen, a later or missing learn-first, and a duplicate id", () => {
    const flows = [{ ...r.flows[0], learnFirst: ["PLY-02", "PLY-09"] }, r.flows[1], { ...r.flows[1] }];
    const errors = crossCheck(flows, new Set());
    expect(errors).toEqual(expect.arrayContaining([
      expect.stringContaining("PLY-01: \"Learn first\" names PLY-02, which comes later"),
      expect.stringContaining("names PLY-09, which does not exist"),
      expect.stringContaining("Screen\" names m-login"),
      expect.stringContaining("PLY-02 is used twice"),
    ]));
  });
});

describe("parseShotList", () => {
  it("reads key, device and title from the capture's literal list", () => {
    const src = `export const SHOTS = [\n  { key: "m-login", device: "phone", title: "Sign in" },\n  { title: 'Members', key: 'a-members', device: 'laptop' },\n];`;
    expect(parseShotList(src)).toEqual([
      { key: "m-login", device: "phone", title: "Sign in" },
      { key: "a-members", device: "laptop", title: "Members" },
    ]);
  });
});
