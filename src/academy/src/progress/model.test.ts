import { describe, expect, it } from "vitest";
import { EMPTY, doneCount, markSeen, nextUp, revive, setDone } from "./model";

describe("progress", () => {
  it("records a seen step once and remembers where the reader is", () => {
    const a = markSeen(EMPTY, "PLY-01", 2);
    const b = markSeen(a, "PLY-01", 1);
    expect(b.seen["PLY-01"]).toEqual([1, 2]);
    expect(b.last).toEqual({ flow: "PLY-01", step: 1 });
    expect(markSeen(b, "PLY-01", 1)).toBe(b);
  });

  it("is done only when marked, and can be unmarked", () => {
    const seen = markSeen(EMPTY, "PLY-01", 1);
    expect(doneCount(seen, ["PLY-01"])).toBe(0);
    const done = setDone(seen, "PLY-01", true, new Date("2026-12-15T00:00:00Z"));
    expect(done.done).toEqual({ "PLY-01": "2026-12-15T00:00:00.000Z" });
    expect(setDone(done, "PLY-01", true)).toBe(done);
    expect(setDone(done, "PLY-01", false).done).toEqual({});
  });

  it("names the first flow not done as next up", () => {
    const p = setDone(EMPTY, "PLY-01", true);
    expect(nextUp(p, ["PLY-01", "PLY-02"])).toBe("PLY-02");
    expect(nextUp(setDone(p, "PLY-02", true), ["PLY-01", "PLY-02"])).toBeUndefined();
  });

  it("revives only a sound version-1 shape, dropping flows that no longer exist", () => {
    const known = new Set(["PLY-01"]);
    expect(revive(null, known)).toBe(EMPTY);
    expect(revive("{not json", known)).toBe(EMPTY);
    expect(revive(JSON.stringify({ version: 2, seen: {}, done: {} }), known)).toBe(EMPTY);
    const kept = revive(JSON.stringify({
      version: 1, seen: { "PLY-01": [1, "x", 2], "OLD-01": [1] }, done: { "OLD-01": "t" }, last: { flow: "OLD-01", step: 1 },
    }), known);
    expect(kept).toEqual({ version: 1, seen: { "PLY-01": [1, 2] }, done: {}, last: undefined });
  });
});
