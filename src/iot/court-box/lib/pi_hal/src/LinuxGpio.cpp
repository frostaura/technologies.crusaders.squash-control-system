#include "pi_hal/LinuxGpio.h"

#include <stdio.h>
#include <string.h>

#ifdef __linux__
#include <fcntl.h>
#include <linux/gpio.h>
#include <sys/ioctl.h>
#include <unistd.h>
#endif

namespace pi_hal {

#ifdef __linux__
namespace {

constexpr char kConsumer[] = "crusaders-court";

} // namespace
#endif

LinuxGpio::LinuxGpio() : chipFd_(-1), lineFd_() {
  for (int& fd : lineFd_) {
    fd = -1;
  }
}

LinuxGpio::~LinuxGpio() {
  close();
}

#ifdef __linux__

bool LinuxGpio::open(const char* chipPath) {
  close();
  chipFd_ = ::open(chipPath, O_RDWR | O_CLOEXEC);
  return chipFd_ >= 0;
}

bool LinuxGpio::findChipByLabel(const char* label, char* out, size_t cap) {
  for (unsigned n = 0U; n < 16U; ++n) {
    char path[32];
    snprintf(path, sizeof(path), "/dev/gpiochip%u", n);
    const int fd = ::open(path, O_RDONLY | O_CLOEXEC);
    if (fd < 0) {
      continue;
    }
    gpiochip_info info;
    memset(&info, 0, sizeof(info));
    const bool ok = ioctl(fd, GPIO_GET_CHIPINFO_IOCTL, &info) == 0;
    ::close(fd);
    if (ok && strncmp(info.label, label, sizeof(info.label)) == 0) {
      const int written = snprintf(out, cap, "%s", path);
      return written > 0 && static_cast<size_t>(written) < cap;
    }
  }
  return false;
}

bool LinuxGpio::request(uint8_t line, uint64_t flags, bool high) {
  if (chipFd_ < 0 || line >= kMaxGpioLines) {
    return false;
  }
  if (lineFd_[line] >= 0) {
    ::close(lineFd_[line]);
    lineFd_[line] = -1;
  }
  gpio_v2_line_request req;
  memset(&req, 0, sizeof(req));
  req.offsets[0] = line;
  req.num_lines = 1U;
  snprintf(req.consumer, sizeof(req.consumer), "%s", kConsumer);
  req.config.flags = flags;
  if ((flags & GPIO_V2_LINE_FLAG_OUTPUT) != 0U) {
    // The initial level is in the request itself: the line becomes an output
    // already at it, never for an instant at whatever it held before.
    req.config.num_attrs = 1U;
    req.config.attrs[0].attr.id = GPIO_V2_LINE_ATTR_ID_OUTPUT_VALUES;
    req.config.attrs[0].attr.values = high ? 1U : 0U;
    req.config.attrs[0].mask = 1U;
  }
  if (ioctl(chipFd_, GPIO_V2_GET_LINE_IOCTL, &req) != 0 || req.fd < 0) {
    return false;
  }
  lineFd_[line] = req.fd;
  return true;
}

bool LinuxGpio::claimOutput(uint8_t line, bool high) {
  return request(line, GPIO_V2_LINE_FLAG_OUTPUT, high);
}

bool LinuxGpio::claimInputPullUp(uint8_t line) {
  return request(line, GPIO_V2_LINE_FLAG_INPUT | GPIO_V2_LINE_FLAG_BIAS_PULL_UP, false);
}

bool LinuxGpio::write(uint8_t line, bool high) {
  if (line >= kMaxGpioLines || lineFd_[line] < 0) {
    return false;
  }
  gpio_v2_line_values values;
  memset(&values, 0, sizeof(values));
  values.bits = high ? 1U : 0U;
  values.mask = 1U;
  return ioctl(lineFd_[line], GPIO_V2_LINE_SET_VALUES_IOCTL, &values) == 0;
}

int LinuxGpio::read(uint8_t line) {
  if (line >= kMaxGpioLines || lineFd_[line] < 0) {
    return -1;
  }
  gpio_v2_line_values values;
  memset(&values, 0, sizeof(values));
  values.mask = 1U;
  if (ioctl(lineFd_[line], GPIO_V2_LINE_GET_VALUES_IOCTL, &values) != 0) {
    return -1;
  }
  return (values.bits & 1U) != 0U ? 1 : 0;
}

void LinuxGpio::releaseToPullDown(uint8_t line) {
  if (line >= kMaxGpioLines || lineFd_[line] < 0) {
    return;
  }
  gpio_v2_line_config config;
  memset(&config, 0, sizeof(config));
  config.flags = GPIO_V2_LINE_FLAG_INPUT | GPIO_V2_LINE_FLAG_BIAS_PULL_DOWN;
  static_cast<void>(ioctl(lineFd_[line], GPIO_V2_LINE_SET_CONFIG_IOCTL, &config));
  ::close(lineFd_[line]);
  lineFd_[line] = -1;
}

void LinuxGpio::close() {
  for (int& fd : lineFd_) {
    if (fd >= 0) {
      ::close(fd);
      fd = -1;
    }
  }
  if (chipFd_ >= 0) {
    ::close(chipFd_);
    chipFd_ = -1;
  }
}

#else // not Linux: every claim fails, so nothing anywhere can believe it drives a pin.

bool LinuxGpio::open(const char* chipPath) {
  static_cast<void>(chipPath);
  return false;
}

bool LinuxGpio::findChipByLabel(const char* label, char* out, size_t cap) {
  static_cast<void>(label);
  static_cast<void>(out);
  static_cast<void>(cap);
  return false;
}

bool LinuxGpio::request(uint8_t line, uint64_t flags, bool high) {
  static_cast<void>(line);
  static_cast<void>(flags);
  static_cast<void>(high);
  return false;
}

bool LinuxGpio::claimOutput(uint8_t line, bool high) {
  return request(line, 0U, high);
}

bool LinuxGpio::claimInputPullUp(uint8_t line) {
  return request(line, 0U, false);
}

bool LinuxGpio::write(uint8_t line, bool high) {
  static_cast<void>(line);
  static_cast<void>(high);
  return false;
}

int LinuxGpio::read(uint8_t line) {
  static_cast<void>(line);
  return -1;
}

void LinuxGpio::releaseToPullDown(uint8_t line) {
  static_cast<void>(line);
}

void LinuxGpio::close() {
}

#endif

} // namespace pi_hal
