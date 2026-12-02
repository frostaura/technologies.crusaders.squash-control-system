// What the Pi knows about its own boot, for the bridge's restore and `diag`:
//
//   * POWER-ON OR WARM. The ESP8266 told them apart by its reset reason and kept
//     its warm epoch in RTC memory, which a power cut clears. The Pi's equivalent
//     is the kernel's boot id (/proc/sys/kernel/random/boot_id): the same id as
//     the last run is a process restart (warm — the records on disk are as fresh
//     as the epoch says); a new one is a reboot or a power cut (cold).
//   * THE EPOCH. CLOCK_BOOTTIME in milliseconds: it runs from the kernel's boot,
//     straight through process restarts and suspends, and starts again at a
//     reboot — exactly the RTC epoch's contract.
//   * WHY THE LAST RUN ENDED, as the `diag.reset` word: `power_on`; `software`
//     after the bridge asked for a restart; `external` after a stop (SIGTERM —
//     a redeploy, `docker stop`); `exception` when the last run left no word at
//     all, which is a crash or a kill.
//
// All of it lives in one small file in the data directory.

#ifndef CRUSADERS_PI_HAL_BOARDSTATE_H
#define CRUSADERS_PI_HAL_BOARDSTATE_H

#include <stddef.h>
#include <stdint.h>

namespace pi_hal {

inline constexpr size_t kBootIdLen = 36U;

enum class ExitWord : uint8_t { None = 0U, Software, External };

class BoardState {
public:
  /// Reads the last run's record from `dir`, compares boot ids and writes this
  /// run's record (with no exit word yet). `bootIdPath` is injectable for tests.
  bool begin(const char* dir, const char* bootIdPath = "/proc/sys/kernel/random/boot_id");

  bool powerOn() const { return powerOn_; }

  const char* resetWord() const { return resetWord_; }

  /// Records why this run is ending, for the next run's resetWord().
  void recordExit(ExitWord word);

  /// CLOCK_BOOTTIME in ms.
  static uint64_t bootMs();

private:
  bool write(ExitWord word);

  char path_[256] = {};
  char bootId_[kBootIdLen + 1U] = {};
  bool powerOn_ = true;
  const char* resetWord_ = "power_on";
};

} // namespace pi_hal

#endif // CRUSADERS_PI_HAL_BOARDSTATE_H
