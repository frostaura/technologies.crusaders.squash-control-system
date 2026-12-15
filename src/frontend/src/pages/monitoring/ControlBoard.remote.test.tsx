import { afterEach, beforeEach, describe, expect, it as vitestIt, vi } from "vitest";
import { settledIt } from "@/test/settled";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { ControlBoardPage } from "./ControlBoard";
import { renderPage, SETTINGS_FIXTURE, signIn, stubFetch, type FetchStub, type StubRoute } from "../../test/harness";
import { boardCourtFixture, boardFixture, EVENING } from "../../test/monitoringFixtures";
import type { ControlBoardCourt, ControlBoardRemote, ControlBoardRemoteCommand, ControlBoardView } from "../../lib/adminApi";

const it = settledIt(vitestIt);

/**
 * Switching a court from the Control board (`device-api.md` §15): the two dialogs, the state lines
 * the box's answer drives, the refusals, optimistic display with rollback, a lost reply read back,
 * an older API with no `remote` block, and the wall, which shows what was switched but never a switch.
 */

const ON_PATH = "/api/v1/admin/courts/2/lights/on";
const OFF_PATH = "/api/v1/admin/courts/2/lights/off";

/** A dark, empty court the API will switch on. */
function darkCourt(remote: Partial<ControlBoardRemote> = {}): ControlBoardCourt {
  const base = boardCourtFixture();
  return boardCourtFixture({
    lights: { ...base.lights!, state: "off", since: null, until: null, seconds_remaining: null },
    current: null,
    remote: { can_switch_on: true, can_switch_off: false, cannot_reason: null, last: null, ...remote },
  });
}

/** The default lit court (Thandi Mokoena, checked in), switchable off. */
function litCourt(remote: Partial<ControlBoardRemote> = {}): ControlBoardCourt {
  return boardCourtFixture({ remote: { can_switch_on: false, can_switch_off: true, cannot_reason: null, last: null, ...remote } });
}

function command(over: Partial<ControlBoardRemoteCommand> = {}): ControlBoardRemoteCommand {
  return { kind: "on", issued_at: EVENING, issued_by_name: "Dean Martin", reason: "Coaching session", state: "sent", ...over };
}

const routes = (board: ControlBoardView | unknown[], extra: StubRoute[] = []): StubRoute[] => [
  { path: "/api/v1/whoami", body: signIn({ isAdmin: true }) },
  { path: "/api/v1/admin/settings/", body: SETTINGS_FIXTURE },
  Array.isArray(board)
    ? { path: "/api/v1/admin/control-board", body: null, sequence: board }
    : { path: "/api/v1/admin/control-board", body: board },
  { method: "POST", path: "/api/v1/admin/control-board/stream-ticket", status: 503, body: {} },
  ...extra,
];

/** Holds every POST to `path` until `release()`, so the optimistic state can be seen in flight. */
function holdPosts(path: string): { release: () => void } {
  const stubbed = globalThis.fetch;
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    if (String(input).startsWith(path)) await gate;
    return stubbed(input, init);
  }));
  return { release };
}

function postsTo(stub: FetchStub, path: string) {
  return stub.calls.filter((c) => c.method === "POST" && c.path === path);
}

async function openDialog(name: RegExp): Promise<HTMLElement> {
  fireEvent.click(await screen.findByRole("button", { name }));
  return screen.findByRole("dialog");
}

function typeReason(dialog: HTMLElement, text: string) {
  fireEvent.change(within(dialog).getByRole("textbox"), { target: { value: text } });
}

describe("switching a court on from the board", () => {
  beforeEach(() => {
    signIn({ isAdmin: true });
    try { window.localStorage.clear(); } catch { /* see setup.ts */ }
  });
  afterEach(() => { vi.useRealTimers(); });

  it("says it is free and takes ~15 s, defaults to 30 minutes, and sends the minutes and the reason", async () => {
    // A later read: the server's own record replaces the press once the board has been read again.
    const after = boardFixture({ generated_at: "2026-09-22T16:00:45.000Z", courts: [darkCourt({ can_switch_on: false, last: command() })] });
    const stub = stubFetch(routes([boardFixture({ courts: [darkCourt()] }), after], [
      { method: "POST", path: ON_PATH, body: {} },
    ]));
    renderPage(<ControlBoardPage />);

    const dialog = await openDialog(/Switch on…/);
    expect(dialog).toHaveTextContent("Free — nobody is charged.");
    expect(dialog).toHaveTextContent(/within about 15 seconds/);
    const minutes = within(dialog).getByRole("spinbutton");
    expect(minutes).toHaveValue(30);
    expect(minutes).toHaveAttribute("min", "1");
    expect(minutes).toHaveAttribute("max", "90");
    expect(within(dialog).getByRole("radio", { name: "30 minutes" })).toHaveAttribute("aria-checked", "true");

    fireEvent.click(within(dialog).getByRole("radio", { name: "45 minutes" }));
    expect(minutes).toHaveValue(45);
    typeReason(dialog, "  Coaching session ");
    fireEvent.click(within(dialog).getByRole("button", { name: "Switch on" }));

    await waitFor(() => expect(postsTo(stub, ON_PATH)).toHaveLength(1));
    expect(postsTo(stub, ON_PATH)[0].body).toEqual({ minutes: 45, reason: "Coaching session" });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    // The board is read again, and the server's own record is what the tile then shows.
    expect(await screen.findByText(/On by Dean Martin at 18:00 · Coaching session/)).toBeInTheDocument();
  });

  it("will not send without a reason, and says why instead of greying the button", async () => {
    const stub = stubFetch(routes(boardFixture({ courts: [darkCourt()] }), [{ method: "POST", path: ON_PATH, body: {} }]));
    renderPage(<ControlBoardPage />);
    const dialog = await openDialog(/Switch on…/);
    const confirm = within(dialog).getByRole("button", { name: "Switch on" });
    expect(confirm).not.toBeDisabled();
    fireEvent.click(confirm);
    expect(await within(dialog).findByText(/Say why/)).toBeInTheDocument();
    expect(postsTo(stub, ON_PATH)).toHaveLength(0);
  });

  it("bounds the minutes by the API's max_minutes, offering only the presets that fit", async () => {
    const stub = stubFetch(routes(boardFixture({ courts: [darkCourt({ max_minutes: 40 })] }), [
      { method: "POST", path: ON_PATH, body: {} },
    ]));
    renderPage(<ControlBoardPage />);
    const dialog = await openDialog(/Switch on…/);
    const minutes = within(dialog).getByRole("spinbutton");
    expect(minutes).toHaveAttribute("max", "40");
    expect(minutes).toHaveValue(30);
    expect(dialog).toHaveTextContent("Minutes (1–40)");
    expect(within(dialog).getAllByRole("radio")).toHaveLength(2);
    expect(within(dialog).getByRole("radio", { name: "30 minutes" })).toHaveAttribute("aria-checked", "true");
    expect(within(dialog).queryByRole("radio", { name: "45 minutes" })).not.toBeInTheDocument();
    typeReason(dialog, "Court check");
    fireEvent.change(minutes, { target: { value: "45" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Switch on" }));
    expect((await within(dialog).findAllByText(/whole number of minutes from 1 to 40/)).length).toBeGreaterThan(0);
    expect(postsTo(stub, ON_PATH)).toHaveLength(0);
  });

  it("refuses minutes outside 1–90 in words, before anything is sent", async () => {
    const stub = stubFetch(routes(boardFixture({ courts: [darkCourt()] }), [{ method: "POST", path: ON_PATH, body: {} }]));
    renderPage(<ControlBoardPage />);
    const dialog = await openDialog(/Switch on…/);
    typeReason(dialog, "Court check");
    fireEvent.change(within(dialog).getByRole("spinbutton"), { target: { value: "120" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Switch on" }));
    expect((await within(dialog).findAllByText(/whole number of minutes from 1 to 90/)).length).toBeGreaterThan(0);
    expect(postsTo(stub, ON_PATH)).toHaveLength(0);
  });

  it("shows 'Sent — waiting for the box' the moment it is pressed, and takes it back on a refusal", async () => {
    stubFetch(routes(boardFixture({ courts: [darkCourt()] }), [
      { method: "POST", path: ON_PATH, status: 409, body: { error: "court_in_use" } },
    ]));
    const held = holdPosts(ON_PATH);
    renderPage(<ControlBoardPage />);
    const dialog = await openDialog(/Switch on…/);
    typeReason(dialog, "Coaching session");
    fireEvent.click(within(dialog).getByRole("button", { name: "Switch on" }));

    // Optimistic: on the tile before the API has answered, by "you".
    const line = await waitFor(() => {
      const found = document.querySelector("[data-remote-state='sent']");
      expect(found).not.toBeNull();
      return found!;
    });
    expect(line).toHaveTextContent("Sent — waiting for the box.");
    expect(line).toHaveTextContent(/On by you at \d\d:\d\d · Coaching session/);

    held.release();
    // Rollback: the line goes, and the dialog — still open — says why in the club's words.
    expect(await within(dialog).findByText(/Somebody has this court right now/)).toBeInTheDocument();
    expect(document.querySelector("[data-remote-state]")).toBeNull();
  });

  it("says how many minutes would fit when a booking starts inside the window", async () => {
    stubFetch(routes(boardFixture({ courts: [darkCourt()] }), [
      { method: "POST", path: ON_PATH, status: 409, body: { error: "would_overlap", fits_minutes: 20 } },
    ]));
    renderPage(<ControlBoardPage />);
    const dialog = await openDialog(/Switch on…/);
    typeReason(dialog, "Coaching session");
    fireEvent.click(within(dialog).getByRole("button", { name: "Switch on" }));
    expect(await within(dialog).findByText("A booking starts inside that time — 20 minutes fit before it.")).toBeInTheDocument();
  });

  it.each([
    ["court_not_on_device", /No box the club has acknowledged drives this court/],
    ["restore_disabled", /relay restore switched off in Settings/],
  ])("words the %s refusal", async (code, words) => {
    stubFetch(routes(boardFixture({ courts: [darkCourt()] }), [{ method: "POST", path: ON_PATH, status: 409, body: { error: code } }]));
    renderPage(<ControlBoardPage />);
    const dialog = await openDialog(/Switch on…/);
    typeReason(dialog, "Coaching session");
    fireEvent.click(within(dialog).getByRole("button", { name: "Switch on" }));
    expect(await within(dialog).findByText(words)).toBeInTheDocument();
  });

  it("reads a lost reply back from the board instead of saying it failed", async () => {
    const landed = boardFixture({ generated_at: "2026-09-22T16:00:45.000Z", courts: [darkCourt({ can_switch_on: false, last: command({ issued_at: new Date().toISOString() }) })] });
    const stub = stubFetch(routes([boardFixture({ courts: [darkCourt()] }), landed], [
      { method: "POST", path: ON_PATH, status: 502, body: {} },
    ]));
    renderPage(<ControlBoardPage />);
    const dialog = await openDialog(/Switch on…/);
    typeReason(dialog, "Coaching session");
    fireEvent.click(within(dialog).getByRole("button", { name: "Switch on" }));
    // The board shows the command: the write landed, so the dialog closes as on an answer.
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(postsTo(stub, ON_PATH), "never a silent re-send").toHaveLength(1);
    expect(await screen.findByText("Sent — waiting for the box.")).toBeInTheDocument();
  });
});

describe("switching a court off from the board", () => {
  beforeEach(() => {
    signIn({ isAdmin: true });
    try { window.localStorage.clear(); } catch { /* see setup.ts */ }
  });

  it("names who is playing and the minutes left, says nothing is refunded, and links the member's record", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(EVENING));
    const stub = stubFetch(routes(boardFixture({ courts: [litCourt()] }), [{ method: "POST", path: OFF_PATH, body: {} }]));
    renderPage(<ControlBoardPage />);
    const dialog = await openDialog(/Switch off…/);

    // 18:00:31 → the lights' 18:45 end is 44 m 29 s: 45 minutes, rounded up.
    expect(dialog).toHaveTextContent("Thandi Mokoena is playing, with 45 minutes left.");
    expect(dialog).toHaveTextContent("No minutes are refunded automatically.");
    expect(within(dialog).getByRole("link", { name: "Open Thandi Mokoena's record" })).toHaveAttribute("href", "/admin/members/u1/wallet");
    expect(within(dialog).getByRole("button", { name: "Keep it on" })).toBeInTheDocument();

    typeReason(dialog, "Nobody on court");
    fireEvent.click(within(dialog).getByRole("button", { name: "Switch off" }));
    await waitFor(() => expect(postsTo(stub, OFF_PATH)).toHaveLength(1));
    expect(postsTo(stub, OFF_PATH)[0].body).toEqual({ reason: "Nobody on court" });
    vi.useRealTimers();
  });

  it("says the no-refund line without a link when the court carries no member", async () => {
    const base = litCourt();
    stubFetch(routes(boardFixture({ courts: [{ ...base, current: { ...base.current!, booked_by: null, label: "League night" } }] })));
    renderPage(<ControlBoardPage />);
    const dialog = await openDialog(/Switch off…/);
    expect(dialog).toHaveTextContent(/League night is playing/);
    expect(dialog).toHaveTextContent("No minutes are refunded automatically.");
    expect(within(dialog).queryByRole("link")).not.toBeInTheDocument();
  });

  it.each([
    ["box_cannot_switch_off", /firmware does not take the command/],
    ["already_off", /already off/],
  ])("words the %s refusal and rolls the tile back", async (code, words) => {
    stubFetch(routes(boardFixture({ courts: [litCourt()] }), [{ method: "POST", path: OFF_PATH, status: 409, body: { error: code } }]));
    renderPage(<ControlBoardPage />);
    const dialog = await openDialog(/Switch off…/);
    typeReason(dialog, "Nobody on court");
    fireEvent.click(within(dialog).getByRole("button", { name: "Switch off" }));
    expect(await within(dialog).findByText(words)).toBeInTheDocument();
    expect(document.querySelector("[data-remote-state]")).toBeNull();
    // The switch is still there behind the open dialog — nothing was switched, so nothing is taken away.
    expect(screen.getByRole("button", { name: /Switch off…/, hidden: true })).toBeInTheDocument();
  });
});

describe("what the tile says about a switch", () => {
  beforeEach(() => {
    signIn({ isAdmin: true });
    try { window.localStorage.clear(); } catch { /* see setup.ts */ }
  });

  it.each([
    [command({ state: "sent" }), "Sent — waiting for the box."],
    [command({ state: "not_confirmed" }), "The box did not confirm — check the court."],
    [command({ kind: "off", state: "stale", reason: "Nobody on court" }), "Not switched: a new game had started."],
    [command({ kind: "off", state: "confirmed", reason: "Nobody on court" }), "Switched off — confirmed by the box."],
  ])("says %o as a line with who and why", async (last, words) => {
    stubFetch(routes(boardFixture({ courts: [darkCourt({ can_switch_on: false, last })] })));
    renderPage(<ControlBoardPage />);
    const line = await screen.findByText(words);
    const box = line.closest("[data-remote-state]")!;
    expect(box).toHaveTextContent(`by Dean Martin at 18:00 · ${last.reason}`);
  });

  it("gives the box's own confirmation time when it confirmed after the command", async () => {
    const base = boardCourtFixture();
    const court = boardCourtFixture({
      lights: { ...base.lights!, confirmed_state: "on", confirmed_at: "2026-09-22T16:01:10.000Z" },
      remote: { can_switch_on: false, can_switch_off: true, cannot_reason: null, last: command({ state: "confirmed" }) },
    });
    stubFetch(routes(boardFixture({ courts: [court] })));
    renderPage(<ControlBoardPage />);
    expect(await screen.findByText("Switched on — confirmed by the box at 18:01.")).toBeInTheDocument();
  });

  it("uses the command's own confirmed_at, not the light's, and gives no time when it has none", async () => {
    const base = boardCourtFixture();
    const court = (confirmedAt: string | null, id: string, n: number, name: string) => boardCourtFixture({
      court_id: id, court_number: n, name,
      lights: { ...base.lights!, confirmed_state: "on", confirmed_at: "2026-09-22T16:05:00.000Z" },
      remote: { can_switch_on: false, can_switch_off: false, cannot_reason: null, last: command({ state: "confirmed", confirmed_at: confirmedAt }) },
    });
    stubFetch(routes(boardFixture({ courts: [court("2026-09-22T16:00:40.000Z", "c2", 2, "Court 2"), court(null, "c3", 3, "Court 3")] })));
    renderPage(<ControlBoardPage />);
    expect(await screen.findByText("Switched on — confirmed by the box at 18:00.")).toBeInTheDocument();
    expect(screen.getByText("Switched on — confirmed by the box.")).toBeInTheDocument();
    const lines = Array.from(document.querySelectorAll("[data-remote-state]")).map((e) => e.textContent ?? "");
    expect(lines.some((t) => t.includes("18:05"))).toBe(false);
  });

  it("says why a court cannot be switched instead of rendering a dead button", async () => {
    stubFetch(routes(boardFixture({
      courts: [darkCourt({ can_switch_on: false, cannot_reason: "court_not_on_device" })],
    })));
    renderPage(<ControlBoardPage />);
    expect(await screen.findByText(/No box the club has acknowledged drives this court/)).toBeInTheDocument();
    expect(screen.queryByText("court_not_on_device")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Switch (on|off)…/ })).not.toBeInTheDocument();
  });

  it("shows the state line on the wall, but never a switch or why there is none", async () => {
    const courts = [
      darkCourt({ last: command() }),
      { ...litCourt({ can_switch_off: false, cannot_reason: "box_cannot_switch_off" }), court_id: "c3", court_number: 3, name: "Court 3" },
    ];
    stubFetch(routes(boardFixture({ courts })));
    renderPage(<ControlBoardPage />);
    await screen.findByRole("button", { name: /Switch on…/ });
    fireEvent.click(screen.getByRole("switch", { name: "Wall view" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: /Switch on…/ })).not.toBeInTheDocument());
    expect(screen.getByText("Sent — waiting for the box.")).toBeInTheDocument();
    expect(screen.queryByText(/its firmware does not take the command/)).not.toBeInTheDocument();
  });
});
