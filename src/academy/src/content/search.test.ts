import { describe, expect, it } from "vitest";
import type { Flow } from "./types";
import { normalise, search } from "./search";

const base: Flow = {
  id: "PLY-01", title: "Sign in", path: "players", section: "Joining", who: "member", startsAt: "", needs: "",
  level: "Foundation", learnFirst: [], whatYouLearn: "Your email opens the app.", steps: [{ text: 'Press **"Sign in"**.', items: [] }],
  workedWhen: "", variations: ["Wrong password"], where: "", source: { file: "f", line: 1 },
};
const other: Flow = { ...base, id: "PLY-02", title: "Cancel a booking", whatYouLearn: "A cancel refunds your minutes.", steps: [{ text: "Tap Cancel.", items: [] }], variations: [] };

describe("search", () => {
  it("strips markdown and case", () => {
    expect(normalise('**"Sign In"**')).toBe("sign in");
  });
  it("needs every term, and ranks a title match first", () => {
    expect(search([base, other], "cancel").map((h) => h.flow.id)).toEqual(["PLY-02"]);
    expect(search([base, other], "sign password").map((h) => h.flow.id)).toEqual(["PLY-01"]);
    expect(search([base, other], "sign nothing")).toEqual([]);
  });
  it("finds a flow by its id", () => {
    expect(search([base, other], "ply-02")[0].flow.id).toBe("PLY-02");
  });
});
