#include "pi_hal/PiRelay.h"

namespace pi_hal {

PiRelay::PiRelay(IGpio& gpio, hal::RelayPolarity polarity)
    : gpio_(gpio), polarity_(polarity), state_(), failures_(0U), observer_(nullptr),
      observerContext_(nullptr) {
  for (bool& s : state_) {
    s = false;
  }
}

bool PiRelay::begin() {
  bool ok = true;
  for (uint8_t i = 0U; i < hal::kRelayChannelCount; ++i) {
    state_[i] = false;
    const bool offHigh = hal::relayLevelFor(false, polarity_) == hal::PinLevel::kHigh;
    if (!gpio_.claimOutput(kRelayWires[i].bcm, offHigh)) {
      ok = false;
    }
  }
  return ok;
}

void PiRelay::drive(uint8_t channel) {
  const bool high = hal::relayLevelFor(state_[channel], polarity_) == hal::PinLevel::kHigh;
  if (!gpio_.write(kRelayWires[channel].bcm, high)) {
    if (failures_ < UINT16_MAX) {
      ++failures_;
    }
  }
}

void PiRelay::set(uint8_t channel, bool on) {
  if (channel >= hal::kRelayChannelCount) {
    return; // never clamped: an out-of-range index touches nothing
  }
  const bool changed = state_[channel] != on;
  state_[channel] = on;
  drive(channel);
  if (changed && observer_ != nullptr) {
    observer_(channel, on, hal::relayLevelFor(on, polarity_) == hal::PinLevel::kHigh, observerContext_);
  }
}

bool PiRelay::isOn(uint8_t channel) const {
  return channel < hal::kRelayChannelCount && state_[channel];
}

void PiRelay::allOff() {
  for (uint8_t i = 0U; i < hal::kRelayChannelCount; ++i) {
    set(i, false);
  }
}

void PiRelay::setPolarity(hal::RelayPolarity polarity) {
  polarity_ = polarity;
  // Every channel re-driven at the new level, open ones included: on the Pi an
  // open relay is driven at its OFF level, never left floating.
  for (uint8_t i = 0U; i < hal::kRelayChannelCount; ++i) {
    drive(i);
  }
}

void PiRelay::shutdown() {
  allOff();
  for (uint8_t i = 0U; i < hal::kRelayChannelCount; ++i) {
    gpio_.releaseToPullDown(kRelayWires[i].bcm);
  }
}

void PiRelay::setObserver(RelayObserver observer, void* context) {
  observer_ = observer;
  observerContext_ = context;
}

} // namespace pi_hal
