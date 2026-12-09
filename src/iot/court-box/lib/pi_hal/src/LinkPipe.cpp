#include "pi_hal/LinkPipe.h"

#include <stdio.h>

namespace pi_hal {

LinkPipe::LinkPipe() : mutex_(), toBridge_(), toRelay_(), relay_(*this, 0U), bridge_(*this, 1U) {
}

void LinkPipe::traceByte(uint8_t side, uint8_t byte) {
  Ring& ring = outbound(side);
  if (byte == static_cast<uint8_t>('\n') || ring.lineLen + 1U >= sizeof(ring.line)) {
    ring.line[ring.lineLen] = '\0';
    printf("[link] %s> %s\n", side == 0U ? "relay" : "bridge", ring.line);
    ring.lineLen = 0U;
    return;
  }
  if (byte != static_cast<uint8_t>('\r')) {
    ring.line[ring.lineLen++] = (byte >= 0x20U && byte < 0x7FU) ? static_cast<char>(byte) : '?';
  }
}

bool LinkEnd::connected() {
  return true; // like a UART: no carrier; liveness is the protocol's business
}

size_t LinkEnd::writable() {
  std::lock_guard<std::mutex> lock(pipe_.mutex_);
  const LinkPipe::Ring& ring = pipe_.outbound(side_);
  return kLinkRingBytes - ring.len;
}

size_t LinkEnd::write(const uint8_t* data, size_t len) {
  if (data == nullptr) {
    return 0U;
  }
  std::lock_guard<std::mutex> lock(pipe_.mutex_);
  LinkPipe::Ring& ring = pipe_.outbound(side_);
  size_t taken = 0U;
  while (taken < len && ring.len < kLinkRingBytes) {
    ring.bytes[(ring.head + ring.len) % kLinkRingBytes] = data[taken];
    if (pipe_.trace_) {
      pipe_.traceByte(side_, data[taken]);
    }
    ++ring.len;
    ++taken;
  }
  if (taken < len && ring.overruns < UINT16_MAX) {
    ++ring.overruns; // the reader's ring was full: bytes the peer sent were refused
  }
  return taken;
}

bool LinkEnd::read(uint8_t& out) {
  std::lock_guard<std::mutex> lock(pipe_.mutex_);
  LinkPipe::Ring& ring = pipe_.inbound(side_);
  if (ring.len == 0U) {
    return false;
  }
  out = ring.bytes[ring.head];
  ring.head = (ring.head + 1U) % kLinkRingBytes;
  --ring.len;
  return true;
}

uint16_t LinkEnd::rxOverruns() const {
  std::lock_guard<std::mutex> lock(pipe_.mutex_);
  return pipe_.inbound(side_).overruns;
}

} // namespace pi_hal
