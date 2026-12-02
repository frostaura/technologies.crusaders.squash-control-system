// pi_hal::II2cBus over i2c-dev (/dev/i2c-1 on the Pi 5's header pins 3 and 5),
// and pi_hal::IMicroClock over CLOCK_MONOTONIC.

#ifndef CRUSADERS_PI_HAL_LINUXI2C_H
#define CRUSADERS_PI_HAL_LINUXI2C_H

#include <stddef.h>
#include <stdint.h>

#include "pi_hal/I2c.h"

namespace pi_hal {

class LinuxI2c final : public II2cBus {
public:
  LinuxI2c();
  ~LinuxI2c() override;
  LinuxI2c(const LinuxI2c&) = delete;
  LinuxI2c& operator=(const LinuxI2c&) = delete;

  bool open(const char* path);
  void close();

  bool isOpen() const { return fd_ >= 0; }

  bool write(uint8_t address, const uint8_t* data, size_t len) override;
  bool probe(uint8_t address) override;

private:
  int fd_;
};

class MonotonicMicros final : public IMicroClock {
public:
  uint32_t micros() override;
  void sleepUs(uint32_t us) override;
};

} // namespace pi_hal

#endif // CRUSADERS_PI_HAL_LINUXI2C_H
