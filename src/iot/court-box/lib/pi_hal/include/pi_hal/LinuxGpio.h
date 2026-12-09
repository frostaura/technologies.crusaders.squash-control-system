// pi_hal::IGpio over the Linux GPIO character device (uAPI v2, kernel >= 5.10).
//
// One line request per line: twelve file descriptors, each holding its line for
// as long as this process lives. The kernel frees them when the process dies;
// whether a freed output keeps its level is the pin controller's business, which
// is why the relay half never relies on it (see PiRelay and src/court_pi/main.cpp).

#ifndef CRUSADERS_PI_HAL_LINUXGPIO_H
#define CRUSADERS_PI_HAL_LINUXGPIO_H

#include <stddef.h>
#include <stdint.h>

#include "pi_hal/Gpio.h"

namespace pi_hal {

inline constexpr uint8_t kMaxGpioLines = 64U;

class LinuxGpio final : public IGpio {
public:
  LinuxGpio();
  ~LinuxGpio() override;
  LinuxGpio(const LinuxGpio&) = delete;
  LinuxGpio& operator=(const LinuxGpio&) = delete;

  /// Opens a chip by path (`/dev/gpiochip0`).
  bool open(const char* chipPath);

  /// Finds the chip whose label is `label` among /dev/gpiochip0..15 and writes
  /// its path into `out`. False when none matches.
  static bool findChipByLabel(const char* label, char* out, size_t cap);

  bool claimOutput(uint8_t line, bool high) override;
  bool claimInputPullUp(uint8_t line) override;
  bool write(uint8_t line, bool high) override;
  int read(uint8_t line) override;
  void releaseToPullDown(uint8_t line) override;

  /// Closes every line request and the chip.
  void close();

private:
  bool request(uint8_t line, uint64_t flags, bool high);

  /// Read only by the Linux ioctl paths; a host build off Linux compiles them out.
  [[maybe_unused]] int chipFd_;
  int lineFd_[kMaxGpioLines];
};

} // namespace pi_hal

#endif // CRUSADERS_PI_HAL_LINUXGPIO_H
