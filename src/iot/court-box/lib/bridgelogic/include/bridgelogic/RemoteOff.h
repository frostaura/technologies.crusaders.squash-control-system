// Crusaders Mainframe — switching a court off from the console (bridge 3.2.0,
// device-api.md §15.2, cap `rc:1`).
//
// THE SNAPSHOT STILL NEVER SWITCHES ANYTHING OFF (§4)
// ---------------------------------------------------
// A dropped or truncated answer must never darken a court mid-game, so `courts`
// can only ever owe light. An admin's OFF is therefore its own transient key,
// `lights_off`: up to four `"<cmd>|<relay>|<ref>"` commands, re-sent on every
// beat until the box acknowledges them in `lights_off_done` (or 120 s pass).
//
// THE REF THE BOX LIT IT FOR
// --------------------------
// The server ends the booking at the same instant it records the command, so
// the answer that carries `lights_off` already lists that relay DARK. The box
// therefore cannot ask the snapshot which game is on the court; it remembers,
// per relay, the ref the snapshot last listed while this half held it lit (and
// the ref a reconcile lit it for). A command whose ref is not that one is a new
// game that started since the admin pressed OFF: `stale`, untouched. A relay
// lit with no remembered ref (an online activation not yet listed by any beat)
// is `stale` too — the box never switches off a game it cannot attribute; the
// console's retry then carries `-` (the server believes it dark) and switches
// it off.
//
// ONCE PER COMMAND
// ----------------
// The last eight handled commands are remembered with their result, whatever it
// was: a re-sent command (its acknowledgement was on a beat the server never
// accepted) is acknowledged again with the SAME result and never re-decided —
// a `dark` command re-decided a minute later could switch off the next
// member's game. Held in RAM only: after a bridge restart the server re-sends
// for at most 120 s, the relay it switched off is dark (`dark`), and the
// booking is gone from the snapshot and from /activate, so nothing re-lights it
// for that ref — persisting the ring would buy nothing a flash write is worth.
//
// No Arduino headers, no heap. Host-tested in test_bridgelogic from §15's
// grammar (repoint at the `http/` `v3-heartbeat-response-lights-off` and
// `v3-heartbeat-request-lights-off-done` vectors when they land).

#ifndef CRUSADERS_BRIDGELOGIC_REMOTEOFF_H
#define CRUSADERS_BRIDGELOGIC_REMOTEOFF_H

#include <stddef.h>
#include <stdint.h>

#include "bridgelogic/V3Heartbeat.h"
#include "devlink/Cadence.h"

namespace bridgelogic {

/// One `lights_off` element. `ref` is "" for the wire's `-`.
struct OffCommand {
  uint32_t id = 0U;
  uint8_t relay = 0U;
  char ref[9] = {};
};

class RemoteOff {
public:
  static constexpr uint8_t kMaxCommands = devlink::kMaxLightsOffElements;
  static constexpr uint8_t kRemembered = 8U;

  RemoteOff();

  /// Reads `lights_off` out of a complete answer. Absent: no commands. Adopted:
  /// every element read (at most four). Unreadable: report `lights_off` in
  /// `drift` — a non-array value, an element whose first three fields do not
  /// parse (skipped one by one, §11.2.5), or more than four elements (the
  /// first four are kept); every readable command is still in commands().
  ReadResult read(const char* body, size_t len);

  uint8_t count() const { return count_; }

  const OffCommand& command(uint8_t i) const { return commands_[i]; }

  /// What the box does with `c` when it was not handled before: `off` when the
  /// relay is lit and the command names no ref or the ref it was lit for,
  /// `dark` when it is not lit, `stale` when it is lit for another game.
  devlink::OffResult decide(const OffCommand& c, bool lit) const;

  /// The snapshot as just adopted: every relay this half holds lit that the
  /// snapshot lists lit remembers that ref. Dark entries change nothing — the
  /// answer carrying an OFF lists its relay dark already.
  void observe(const Snapshot& snap, uint8_t heldMask);

  /// A reconcile lit `relay` for `ref`.
  void lit(uint8_t relay, const char* ref);

  /// `relay` was released, by whatever cause: it is lit for nobody.
  void released(uint8_t relay);

  /// The ref `relay` was lit for, "" when unknown.
  const char* litRef(uint8_t relay) const;

  /// True, with its result, when `id` is one of the last eight handled.
  bool handledBefore(uint32_t id, devlink::OffResult& result) const;

  /// `id` was handled with `result`: remembered (once) and acknowledged on the
  /// next request (once per request).
  void handled(uint32_t id, devlink::OffResult result);

  /// The acknowledgements the next request carries.
  const devlink::LightsOffDone* done() const { return done_; }

  uint8_t doneCount() const { return doneCount_; }

  /// An accepted beat carried every acknowledgement: they are spent.
  void heard() { doneCount_ = 0U; }

private:
  void remember(uint32_t id, devlink::OffResult result);

  OffCommand commands_[kMaxCommands];
  uint8_t count_;
  char litRef_[kSnapshotRelays][9];
  uint32_t ringIds_[kRemembered];
  devlink::OffResult ringResults_[kRemembered];
  uint8_t ringNext_;
  uint8_t ringCount_;
  devlink::LightsOffDone done_[devlink::kMaxLightsOffElements];
  uint8_t doneCount_;
};

} // namespace bridgelogic

#endif // CRUSADERS_BRIDGELOGIC_REMOTEOFF_H
