// The kernel watchdog (/dev/watchdog — the Pi 5's hardware watchdog), standing
// where the Mega's AVR watchdog stood: kicked by the relay half once per pass and
// nowhere else, so a relay half that stops passing reboots the Pi — and a
// rebooting Pi's SSR lines fall back to inputs with their pull-downs (dark).
//
// Optional: a box without the device passed through runs without it and says so.
// Closed with the magic 'V' on a clean stop, so `docker stop` is not a reboot.

#ifndef CRUSADERS_PI_HAL_WATCHDOG_H
#define CRUSADERS_PI_HAL_WATCHDOG_H

#include <stdint.h>

namespace pi_hal {

class Watchdog {
public:
  Watchdog() = default;
  ~Watchdog();
  Watchdog(const Watchdog&) = delete;
  Watchdog& operator=(const Watchdog&) = delete;

  /// Opens `path` and sets the timeout. False when there is no watchdog to open.
  bool open(const char* path, uint32_t timeoutSeconds);

  bool isOpen() const { return fd_ >= 0; }

  void kick();
  /// Disarms (magic close) and closes.
  void disarm();

private:
  int fd_ = -1;
};

} // namespace pi_hal

#endif // CRUSADERS_PI_HAL_WATCHDOG_H
