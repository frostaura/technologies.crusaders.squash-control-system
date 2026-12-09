#include "pi_hal/LinuxI2c.h"

#include <string.h>
#include <time.h>

#ifdef __linux__
#include <fcntl.h>
#include <linux/i2c-dev.h>
#include <linux/i2c.h>
#include <sys/ioctl.h>
#include <unistd.h>
#endif

namespace pi_hal {

LinuxI2c::LinuxI2c() : fd_(-1) {
}

LinuxI2c::~LinuxI2c() {
  close();
}

#ifdef __linux__

bool LinuxI2c::open(const char* path) {
  close();
  fd_ = ::open(path, O_RDWR | O_CLOEXEC);
  return fd_ >= 0;
}

void LinuxI2c::close() {
  if (fd_ >= 0) {
    ::close(fd_);
    fd_ = -1;
  }
}

bool LinuxI2c::write(uint8_t address, const uint8_t* data, size_t len) {
  if (fd_ < 0 || data == nullptr || len == 0U || len > 64U) {
    return false;
  }
  uint8_t copy[64];
  memcpy(copy, data, len);
  i2c_msg msg;
  memset(&msg, 0, sizeof(msg));
  msg.addr = address;
  msg.flags = 0U;
  msg.len = static_cast<uint16_t>(len);
  msg.buf = copy;
  i2c_rdwr_ioctl_data xfer;
  xfer.msgs = &msg;
  xfer.nmsgs = 1U;
  return ioctl(fd_, I2C_RDWR, &xfer) == 1;
}

bool LinuxI2c::probe(uint8_t address) {
  if (fd_ < 0) {
    return false;
  }
  uint8_t byte = 0U;
  i2c_msg msg;
  memset(&msg, 0, sizeof(msg));
  msg.addr = address;
  msg.flags = I2C_M_RD;
  msg.len = 1U;
  msg.buf = &byte;
  i2c_rdwr_ioctl_data xfer;
  xfer.msgs = &msg;
  xfer.nmsgs = 1U;
  return ioctl(fd_, I2C_RDWR, &xfer) == 1;
}

#else

bool LinuxI2c::open(const char* path) {
  static_cast<void>(path);
  return false;
}

void LinuxI2c::close() {
}

bool LinuxI2c::write(uint8_t address, const uint8_t* data, size_t len) {
  static_cast<void>(address);
  static_cast<void>(data);
  static_cast<void>(len);
  return false;
}

bool LinuxI2c::probe(uint8_t address) {
  static_cast<void>(address);
  return false;
}

#endif

uint32_t MonotonicMicros::micros() {
  timespec ts;
  clock_gettime(CLOCK_MONOTONIC, &ts);
  const uint64_t us =
      static_cast<uint64_t>(ts.tv_sec) * 1000000ULL + static_cast<uint64_t>(ts.tv_nsec) / 1000ULL;
  return static_cast<uint32_t>(us);
}

void MonotonicMicros::sleepUs(uint32_t us) {
  timespec ts;
  ts.tv_sec = static_cast<time_t>(us / 1000000U);
  ts.tv_nsec = static_cast<long>(us % 1000000U) * 1000L;
  static_cast<void>(nanosleep(&ts, nullptr));
}

} // namespace pi_hal
