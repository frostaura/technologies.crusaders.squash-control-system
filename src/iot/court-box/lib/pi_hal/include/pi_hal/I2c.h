// The two things the LCD driver needs from an I2C bus, and the clock it paces
// the HD44780 with. Small enough to fake, so the byte sequence the panel
// receives is pinned by a host test rather than discovered on the bench.

#ifndef CRUSADERS_PI_HAL_I2C_H
#define CRUSADERS_PI_HAL_I2C_H

#include <stddef.h>
#include <stdint.h>

namespace pi_hal {

class II2cBus {
public:
  virtual ~II2cBus() = default;

  /// One write transaction of `len` bytes to `address`. False on a NACK or a
  /// bus error.
  virtual bool write(uint8_t address, const uint8_t* data, size_t len) = 0;

  /// Does anything answer at `address`? A one-byte READ, not a zero-length
  /// write: the Pi 5's DesignWare controller cannot send an empty message, and
  /// reading a PCF8574 only returns its pin states.
  virtual bool probe(uint8_t address) = 0;
};

/// Microseconds for the panel's timing.
class IMicroClock {
public:
  virtual ~IMicroClock() = default;
  virtual uint32_t micros() = 0;
  virtual void sleepUs(uint32_t us) = 0;
};

} // namespace pi_hal

#endif // CRUSADERS_PI_HAL_I2C_H
