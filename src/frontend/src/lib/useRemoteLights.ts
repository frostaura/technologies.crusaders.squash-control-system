import { useCallback, useEffect, useRef, useState } from "react";
import {
  adminEndpoints, type ControlBoardCourt, type ControlBoardRemote, type ControlBoardRemoteCommand, type ControlBoardView,
} from "./adminApi";
import { writeOrReadBack } from "./lostReply";

/**
 * Switching a court from the Control board (`device-api.md` §15), optimistically.
 *
 * <p>
 * <b>The press shows at once; the server's record replaces it.</b> A press puts a "Sent — waiting
 * for the box" line on the tile in the same frame (by "you", with the reason typed); the open dialog
 * holds the press (pending, a second press ignored) until the API answers. A refusal or a failure takes the line
 * back off — rollback — and the dialog, still open, says why. A success keeps the line until the
 * board has been READ again after the write (a new `generated_at`, never a thin court delta, which
 * carries no `remote`), and from then on the tile shows the server's `remote.last`.
 * </p>
 *
 * <p>
 * <b>A lost reply is read back, never re-sent</b> (`lib/lostReply`): the board is re-read and the
 * court's `remote.last` is this press when it names the same switch and reason, issued no earlier
 * than two minutes before the press (the server's clock is not the browser's).
 * </p>
 */

type Pending = {
  last: ControlBoardRemoteCommand;
  /** The board's `generated_at` when the write succeeded; null while the write is in flight. */
  settledOn: string | null;
};

/** How far the server's `issued_at` may sit before the press and still be this press's. */
const READ_BACK_SKEW_MS = 120_000;

export type RemoteLights = {
  /** The court's remote block as the tile should show it: the server's, or this tab's press over it. */
  remoteOf: (court: ControlBoardCourt) => ControlBoardRemote | null | undefined;
  switchOn: (court: ControlBoardCourt, minutes: number, reason: string) => Promise<void>;
  switchOff: (court: ControlBoardCourt, reason: string) => Promise<void>;
};

export function useRemoteLights(view: ControlBoardView | null, refresh: () => Promise<void>): RemoteLights {
  const [pending, setPending] = useState<Record<number, Pending>>({});
  // The board as last read, for the instant a write settles. A ref: it is read in a callback,
  // and the callback must not be re-made (and every dialog re-rendered) on every frame.
  const generatedAt = useRef<string | null>(view?.generated_at ?? null);
  useEffect(() => { generatedAt.current = view?.generated_at ?? null; }, [view]);
  const currentGeneration = view?.generated_at ?? null;

  const remoteOf = useCallback((court: ControlBoardCourt): ControlBoardRemote | null | undefined => {
    const server = court.remote;
    if (!server) return server;
    const press = pending[court.court_number];
    if (!press) return server;
    // Settled, and the board has been read since: the server's record is the truth now.
    if (press.settledOn !== null && press.settledOn !== currentGeneration) return server;
    // The switches stay as the server last offered them: the dialog that made this press lives
    // inside its switch, and hiding the switch mid-press unmounted the dialog — its pending state,
    // its refusal and its focus with it. The re-read after the write is what takes them away.
    return { ...server, last: press.last };
  }, [pending, currentGeneration]);

  const send = useCallback(async (
    court: ControlBoardCourt, kind: "on" | "off", reason: string, write: () => Promise<unknown>,
  ) => {
    const number = court.court_number;
    const pressedAt = Date.now();
    const last: ControlBoardRemoteCommand = {
      kind, issued_at: new Date(pressedAt).toISOString(), issued_by_name: "you", reason, state: "sent",
    };
    setPending((all) => ({ ...all, [number]: { last, settledOn: null } }));
    try {
      await writeOrReadBack(async () => { await write(); return true; }, async () => {
        const board = await adminEndpoints.controlBoard();
        const found = board.courts.find((c) => c.court_number === number)?.remote?.last ?? null;
        const ours = found && found.kind === kind && found.reason === reason
          && Date.parse(found.issued_at) >= pressedAt - READ_BACK_SKEW_MS;
        return ours ? true : null;
      });
    } catch (error) {
      // Rollback: the tile goes back to what the server last said, and the dialog says why.
      setPending((all) => {
        const rest = { ...all };
        delete rest[number];
        return rest;
      });
      throw error;
    }
    setPending((all) => ({ ...all, [number]: { last, settledOn: generatedAt.current ?? "" } }));
    void refresh();
  }, [refresh]);

  const switchOn = useCallback((court: ControlBoardCourt, minutes: number, reason: string) =>
    send(court, "on", reason, () => adminEndpoints.courtLightsOn(court.court_number, { minutes, reason })), [send]);
  const switchOff = useCallback((court: ControlBoardCourt, reason: string) =>
    send(court, "off", reason, () => adminEndpoints.courtLightsOff(court.court_number, { reason })), [send]);

  return { remoteOf, switchOn, switchOff };
}
