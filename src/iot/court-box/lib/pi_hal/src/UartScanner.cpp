#include "pi_hal/UartScanner.h"

#include <errno.h>
#include <fcntl.h>
#include <string.h>
#include <termios.h>
#include <unistd.h>

namespace pi_hal {

UartScanner::UartScanner() : fd_(-1), baud_(0U), buf_(), len_(0U), pos_(0U) {
}

UartScanner::~UartScanner() {
  close();
}

bool UartScanner::speedFor(uint32_t baud, uint32_t& speed) {
  switch (baud) {
  case 1200U:
    speed = B1200;
    return true;
  case 2400U:
    speed = B2400;
    return true;
  case 4800U:
    speed = B4800;
    return true;
  case 9600U:
    speed = B9600;
    return true;
  case 19200U:
    speed = B19200;
    return true;
  case 38400U:
    speed = B38400;
    return true;
  case 57600U:
    speed = B57600;
    return true;
  case 115200U:
    speed = B115200;
    return true;
  default:
    return false;
  }
}

bool UartScanner::open(const char* path, uint32_t baud) {
  close();
  fd_ = ::open(path, O_RDONLY | O_NOCTTY | O_NONBLOCK | O_CLOEXEC);
  if (fd_ < 0) {
    return false;
  }
  if (!configure(baud)) {
    close();
    return false;
  }
  return true;
}

void UartScanner::close() {
  if (fd_ >= 0) {
    ::close(fd_);
    fd_ = -1;
  }
  len_ = 0U;
  pos_ = 0U;
}

bool UartScanner::configure(uint32_t baud) {
  uint32_t speed = 0U;
  if (fd_ < 0 || !speedFor(baud, speed)) {
    return false;
  }
  termios tio;
  if (tcgetattr(fd_, &tio) != 0) {
    return false;
  }
  cfmakeraw(&tio);
  tio.c_cflag |= static_cast<tcflag_t>(CLOCAL | CREAD);
  tio.c_cflag &= static_cast<tcflag_t>(~(CSTOPB | PARENB | CRTSCTS));
  tio.c_cc[VMIN] = 0;
  tio.c_cc[VTIME] = 0;
  if (cfsetispeed(&tio, static_cast<speed_t>(speed)) != 0 ||
      cfsetospeed(&tio, static_cast<speed_t>(speed)) != 0) {
    return false;
  }
  if (tcsetattr(fd_, TCSANOW, &tio) != 0) {
    return false;
  }
  // Whatever arrived at the previous rate is noise at this one.
  static_cast<void>(tcflush(fd_, TCIFLUSH));
  len_ = 0U;
  pos_ = 0U;
  baud_ = baud;
  return true;
}

void UartScanner::setBaud(uint32_t baud) {
  if (baud == baud_) {
    return;
  }
  static_cast<void>(configure(baud));
}

bool UartScanner::read(uint8_t& out) {
  if (pos_ < len_) {
    out = buf_[pos_++];
    return true;
  }
  if (fd_ < 0) {
    return false;
  }
  const ssize_t n = ::read(fd_, buf_, sizeof(buf_));
  if (n <= 0) {
    return false; // EAGAIN, or a port that went away: nothing to hand out
  }
  len_ = static_cast<size_t>(n);
  pos_ = 0U;
  out = buf_[pos_++];
  return true;
}

} // namespace pi_hal
