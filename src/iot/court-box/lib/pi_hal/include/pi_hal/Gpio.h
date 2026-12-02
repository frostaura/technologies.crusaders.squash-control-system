// A GPIO port small enough to fake: the four things the relays and the buttons
// need from the Pi's GPIO character device, by BCM line number.
//
// LinuxGpio is the real one (the kernel's GPIO v2 uAPI on /dev/gpiochipN, no
// libgpiod, so nothing to version-match on the Pi); tests use a fake.

#ifndef CRUSADERS_PI_HAL_GPIO_H
#define CRUSADERS_PI_HAL_GPIO_H

#include <stdint.h>

namespace pi_hal {

class IGpio {
public:
  virtual ~IGpio() = default;

  /// Claims `line` as an output driven at `high` from the instant of the claim.
  /// The initial level is part of the request, so there is no moment where the
  /// line is an output at the wrong level.
  virtual bool claimOutput(uint8_t line, bool high) = 0;

  /// Claims `line` as an input with the internal pull-up enabled.
  virtual bool claimInputPullUp(uint8_t line) = 0;

  /// Drives a claimed output. False when the line is not claimed or the write failed.
  virtual bool write(uint8_t line, bool high) = 0;

  /// Reads a claimed line: 0 or 1, or -1 when it cannot be read.
  virtual int read(uint8_t line) = 0;

  /// Hands `line` back as an input with the pull-DOWN enabled: what a released
  /// SSR input must look like when this process is no longer driving it.
  virtual void releaseToPullDown(uint8_t line) = 0;
};

} // namespace pi_hal

#endif // CRUSADERS_PI_HAL_GPIO_H
