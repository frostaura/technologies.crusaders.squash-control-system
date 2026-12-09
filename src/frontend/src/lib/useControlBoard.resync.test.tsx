import { afterEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { signIn, stubFetch } from "../test/harness";
import { boardFixture } from "../test/monitoringFixtures";
import { useControlBoard } from "./useControlBoard";

/**
 * 2026-12-09, the first Pi session: the board said "heard 3 minutes ago" and "Last change 19:22"
 * while the box heartbeated every 15 s, until a reload. The stream was open and its keep-alive
 * pings kept arriving, so the socket-silence timer never fired — but the server publishes a court
 * delta only when a light changes, and a box's heartbeat reaches an open board only in the
 * five-minute snapshot. These pin the two self-heals: a re-read after two heartbeats without news,
 * and a reconnect when the promised snapshot stops coming.
 */

type Listener = (e: MessageEvent) => void;
const streams: FakeEventSource[] = [];
class FakeEventSource {
  url: string; onopen: (() => void) | null = null; onerror: (() => void) | null = null; closed = false;
  private listeners = new Map<string, Listener[]>();
  constructor(url: string) { this.url = url; streams.push(this); }
  addEventListener(type: string, fn: Listener) { this.listeners.set(type, [...(this.listeners.get(type) ?? []), fn]); }
  removeEventListener() { /* nothing */ }
  close() { this.closed = true; }
  emit(type: string, data = "") { for (const fn of this.listeners.get(type) ?? []) fn(new MessageEvent(type, { data })); }
}

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); streams.length = 0; });

function boardReads(stub: ReturnType<typeof stubFetch>) {
  return stub.calls.filter((c) => c.method === "GET" && c.path === "/api/v1/admin/control-board").length;
}

describe("the control board's live channel heals itself", () => {
  it("re-reads the club when the stream pings but carries no news for two heartbeats", async () => {
    signIn({ isAdmin: true });
    vi.stubGlobal("EventSource", FakeEventSource);
    const stub = stubFetch([
      { path: "/api/v1/admin/control-board", body: boardFixture() },
      { method: "POST", path: "/api/v1/admin/control-board/stream-ticket", body: { ticket: "t1" } },
    ]);
    const { result } = renderHook(() => useControlBoard({ contentSilenceMs: 200 }));
    await waitFor(() => expect(streams).toHaveLength(1));
    act(() => { streams[0].onopen?.(); });
    expect(result.current.mode).toBe("live");
    const before = boardReads(stub);

    // Pings only: the socket is alive, the board is not hearing anything.
    const pinger = setInterval(() => act(() => streams[0].emit("ping")), 50);
    try {
      await waitFor(() => expect(boardReads(stub)).toBeGreaterThan(before), { timeout: 2000 });
      // And it keeps doing so while the silence lasts — not once and never again.
      const once = boardReads(stub);
      await waitFor(() => expect(boardReads(stub)).toBeGreaterThan(once), { timeout: 2000 });
    } finally {
      clearInterval(pinger);
    }
    // The stream itself was never torn down for it: pings prove the socket, reads fix the board.
    expect(streams[0].closed).toBe(false);
    expect(result.current.mode).toBe("live");
  });

  it("does not re-read while news keeps arriving", async () => {
    signIn({ isAdmin: true });
    vi.stubGlobal("EventSource", FakeEventSource);
    const stub = stubFetch([
      { path: "/api/v1/admin/control-board", body: boardFixture() },
      { method: "POST", path: "/api/v1/admin/control-board/stream-ticket", body: { ticket: "t1" } },
    ]);
    renderHook(() => useControlBoard({ contentSilenceMs: 300 }));
    await waitFor(() => expect(streams).toHaveLength(1));
    act(() => { streams[0].onopen?.(); });
    const before = boardReads(stub);
    const court = JSON.stringify(boardFixture().courts[0]);
    for (let i = 0; i < 8; i++) {
      await act(async () => { streams[0].emit("court", court); await new Promise((r) => setTimeout(r, 100)); });
    }
    expect(boardReads(stub)).toBe(before);
  });

  it("drops and reopens a stream whose periodic snapshot has stopped, though its pings have not", async () => {
    signIn({ isAdmin: true });
    vi.stubGlobal("EventSource", FakeEventSource);
    // A board whose resync interval is 0.1 s: two intervals without a snapshot is overdue.
    stubFetch([
      { path: "/api/v1/admin/control-board", body: boardFixture() },
      { method: "POST", path: "/api/v1/admin/control-board/stream-ticket", body: { ticket: "t1" } },
    ]);
    renderHook(() => useControlBoard({ contentSilenceMs: 60_000 }));
    await waitFor(() => expect(streams.length).toBeGreaterThanOrEqual(1));
    // The connect's snapshot declares the interval; after it, pings only.
    act(() => { streams[0].onopen?.(); streams[0].emit("snapshot", JSON.stringify(boardFixture({ realtime: { resync_seconds: 0.1 } }))); });
    const pinger = setInterval(() => act(() => streams.at(-1)!.emit("ping")), 30);
    try {
      await waitFor(() => expect(streams.length).toBeGreaterThanOrEqual(2), { timeout: 3000 });
    } finally {
      clearInterval(pinger);
    }
    expect(streams[0].closed).toBe(true);
  });
});
