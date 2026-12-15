// Crusaders Mainframe — the Mega's `!CFG` set, owed and drained (bridge 3.2.0).
//
// WHY THE SET IS NO LONGER SENT IN ONE BURST
// ------------------------------------------
// sendMegaSettings() queued all seventeen `!CFG` frames at once — on every Mega
// boot, every revival and EVERY accepted heartbeat. To a 3.0.0 Mega each one is
// an acknowledged command, and MegaTx has eight acknowledged-command slots, so
// nine of them were refused on every beat and each refusal was noted as the
// critical fault `relay_cmd_dropped` (53 within minutes on the Pi's first
// acknowledged box, 2026-12-09). Three things were wrong at once: a false
// critical fault, settings past the eighth that never reached the relay half,
// and — the one a member would feel — an `!ON` arriving in that instant found
// no slot and the member read TRY AGAIN on a court they had paid for.
//
// So the set is OWED, one bit per key, and drained as slots free, never past
// kCfgSlots in flight: kMemberSlots stay free for the frames a person is
// waiting on — a scan's `!ON` and the `!AUTH` behind it, and an `!OFF`,
// `!EXT` or `!WANT`. An owed key that cannot be queued stays owed; it is not a
// dropped relay command and is never counted as one. The same shape as bridge
// 3.1.1's owed `!WANT`.
//
// The hardware keys lead the set and kCfgSlots covers all of them, so after a
// `!BOOT` (which empties every slot) they are queued in one pass, ahead of the
// restore `!WANT` — the relay drive level is right before any relay frame.
//
// No Arduino headers, no heap. Host-tested in test_bridgev3 against the real
// MegaTx.

#ifndef CRUSADERS_BRIDGELOGIC_CFGDRAIN_H
#define CRUSADERS_BRIDGELOGIC_CFGDRAIN_H

#include <stdint.h>

#include "bridgelogic/MegaTx.h"
#include "bridgelogic/V3Heartbeat.h"

namespace bridgelogic {

class CfgDrain {
public:
  /// Acknowledged-command slots a `!CFG` never takes: an `!ON` + its `!AUTH`,
  /// and one relay frame (`!OFF`, `!EXT` or `!WANT`) besides.
  static constexpr uint8_t kMemberSlots = 3U;
  static constexpr uint8_t kCfgSlots = MegaTx::kPendingSlots - kMemberSlots;

  static_assert(kCfgSlots >= kMegaHardwareCfgKeys,
                "every hardware !CFG must be queued in the pass after a !BOOT, before any relay frame");
  static_assert(kMegaCfgKeys <= 32U, "the owed set is one bit per key");

  /// Every key of a `count`-key set is owed (a Mega boot, a revival, an
  /// accepted beat — the set is idempotent, so a repeat is harmless).
  void oweAll(uint8_t count);

  bool owed() const { return owed_ != 0U; }

  /// The first owed key, in set order, when `pending` acknowledged commands
  /// (MegaTx::pendingCount()) leave room for one more `!CFG`.
  bool next(uint8_t pending, uint8_t& index) const;

  /// Key `index` was queued: no longer owed.
  void sent(uint8_t index);

private:
  uint32_t owed_ = 0U;
};

} // namespace bridgelogic

#endif // CRUSADERS_BRIDGELOGIC_CFGDRAIN_H
