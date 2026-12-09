// hal::IScannerPort on a termios serial port: the GM65 on the Pi 5's UART0
// (/dev/ttyAMA0, header pin 10). Receive-only — the scanner's RX is not wired.
//
// Raw 8N1, non-blocking, no line discipline: the relay half's ScanAssembler does
// the framing exactly as it did on the Mega, and its baud auto-detect calls
// setBaud(), which re-programs the open port. Bytes are read from the kernel in
// chunks and handed out one at a time.

#ifndef CRUSADERS_PI_HAL_UARTSCANNER_H
#define CRUSADERS_PI_HAL_UARTSCANNER_H

#include <stddef.h>
#include <stdint.h>

#include "hal/Scanner.h"

namespace pi_hal {

class UartScanner final : public hal::IScannerPort {
public:
  UartScanner();
  ~UartScanner() override;
  UartScanner(const UartScanner&) = delete;
  UartScanner& operator=(const UartScanner&) = delete;

  /// Opens `path` at `baud`. False when the port cannot be opened or the rate
  /// is not one termios knows.
  bool open(const char* path, uint32_t baud);
  void close();

  bool isOpen() const { return fd_ >= 0; }

  bool read(uint8_t& out) override;
  void setBaud(uint32_t baud) override;

  uint32_t baud() const { return baud_; }

  /// Maps a rate to its termios constant; false for one it does not know.
  static bool speedFor(uint32_t baud, uint32_t& speed);

private:
  bool configure(uint32_t baud);

  int fd_;
  uint32_t baud_;
  uint8_t buf_[256];
  size_t len_;
  size_t pos_;
};

} // namespace pi_hal

#endif // CRUSADERS_PI_HAL_UARTSCANNER_H
