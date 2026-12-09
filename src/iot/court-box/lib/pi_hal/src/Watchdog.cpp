#include "pi_hal/Watchdog.h"

#include <fcntl.h>
#include <unistd.h>

#ifdef __linux__
#include <linux/watchdog.h>
#include <sys/ioctl.h>
#endif

namespace pi_hal {

Watchdog::~Watchdog() {
  disarm();
}

bool Watchdog::open(const char* path, uint32_t timeoutSeconds) {
  disarm();
  fd_ = ::open(path, O_WRONLY | O_CLOEXEC);
  if (fd_ < 0) {
    return false;
  }
#ifdef __linux__
  int timeout = static_cast<int>(timeoutSeconds);
  static_cast<void>(ioctl(fd_, WDIOC_SETTIMEOUT, &timeout));
#else
  static_cast<void>(timeoutSeconds);
#endif
  kick();
  return true;
}

void Watchdog::kick() {
  if (fd_ < 0) {
    return;
  }
#ifdef __linux__
  int dummy = 0;
  static_cast<void>(ioctl(fd_, WDIOC_KEEPALIVE, &dummy));
#else
  if (::write(fd_, "k", 1U) != 1) {
    // A watchdog that will not take a kick reboots the Pi: nothing else to do.
  }
#endif
}

void Watchdog::disarm() {
  if (fd_ < 0) {
    return;
  }
  // The magic close: without it closing the device leaves the timer running.
  if (::write(fd_, "V", 1U) != 1) {
    // Nothing more to try; the timer then reboots the Pi, which is the safe side.
  }
  ::close(fd_);
  fd_ = -1;
}

} // namespace pi_hal
