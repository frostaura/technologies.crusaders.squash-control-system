// The serial link between the relay half and the bridge, as an in-process pipe.
//
// On the Mega + ESP8266 box the two halves were two chips joined by a 9600 baud
// UART. On the Pi they are two threads of one process, and this is the wire
// between them: two byte rings behind a mutex, each end a hal::ITransport. The
// protocol on it is unchanged — checksummed `!` frames, acknowledgements, `!LIVE`,
// every timeout — so the relay half still decides on its own when the bridge is
// gone, and still turns the lights off on its own timer.
//
// Nothing here blocks: write() takes what fits, read() pops one byte or reports
// none, exactly the ITransport contract both halves were written against.

#ifndef CRUSADERS_PI_HAL_LINKPIPE_H
#define CRUSADERS_PI_HAL_LINKPIPE_H

#include <stddef.h>
#include <stdint.h>

#include <mutex>

#include "hal/Transport.h"

namespace pi_hal {

inline constexpr size_t kLinkRingBytes = 4096U;

class LinkPipe;

class LinkEnd final : public hal::ITransport {
public:
  bool connected() override;
  size_t writable() override;
  size_t write(const uint8_t* data, size_t len) override;
  bool read(uint8_t& out) override;
  uint16_t rxOverruns() const override;

private:
  friend class LinkPipe;

  LinkEnd(LinkPipe& pipe, uint8_t side) : pipe_(pipe), side_(side) {}

  LinkPipe& pipe_;
  uint8_t side_;
};

class LinkPipe {
public:
  LinkPipe();

  /// The relay half's end (the Mega's Serial3).
  LinkEnd& relayEnd() { return relay_; }

  /// The bridge's end (the ESP's Serial).
  LinkEnd& bridgeEnd() { return bridge_; }

  /// Prints every whole line that crosses the link (`[link] relay> ...` /
  /// `[link] bridge> ...`) — the logic analyser the two-chip box never had.
  void setTrace(bool on) { trace_ = on; }

private:
  friend class LinkEnd;

  struct Ring {
    uint8_t bytes[kLinkRingBytes];
    size_t head;
    size_t len;
    uint16_t overruns;
    char line[160];
    size_t lineLen;
  };

  void traceByte(uint8_t side, uint8_t byte);

  /// side 0 writes into toBridge_ and reads fromBridge (toRelay_); side 1 the reverse.
  Ring& outbound(uint8_t side) { return side == 0U ? toBridge_ : toRelay_; }

  Ring& inbound(uint8_t side) { return side == 0U ? toRelay_ : toBridge_; }

  std::mutex mutex_;
  Ring toBridge_;
  Ring toRelay_;
  LinkEnd relay_;
  LinkEnd bridge_;
  bool trace_ = false;
};

} // namespace pi_hal

#endif // CRUSADERS_PI_HAL_LINKPIPE_H
