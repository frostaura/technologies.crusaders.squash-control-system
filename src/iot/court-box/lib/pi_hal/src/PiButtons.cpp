#include "pi_hal/PiButtons.h"

#include "pi_hal/PinMap.h"

namespace pi_hal {

PiButtons::PiButtons(IGpio& gpio) : gpio_(gpio), failures_(0U) {
}

bool PiButtons::begin() {
  bool ok = true;
  for (uint8_t i = 0U; i < hal::kButtonCount; ++i) {
    if (!gpio_.claimInputPullUp(kButtonWires[i].bcm)) {
      ok = false;
    }
  }
  return ok;
}

hal::PinLevel PiButtons::read(uint8_t channel) {
  if (channel >= hal::kButtonCount) {
    return hal::kButtonReleasedLevel;
  }
  const int level = gpio_.read(kButtonWires[channel].bcm);
  if (level < 0) {
    if (failures_ < UINT16_MAX) {
      ++failures_;
    }
    return hal::kButtonReleasedLevel;
  }
  return level == 0 ? hal::PinLevel::kLow : hal::PinLevel::kHigh;
}

} // namespace pi_hal
