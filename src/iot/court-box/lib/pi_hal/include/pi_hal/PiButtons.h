// hal::IButtonPort on the Pi's GPIO: eight buttons to ground, internal pull-ups.
// Pressed reads LOW, exactly as on the Mega, so courtlogic's debounce and its
// key map are unchanged. A line that cannot be read reads RELEASED: a pin that
// does not work must never look pressed.

#ifndef CRUSADERS_PI_HAL_PIBUTTONS_H
#define CRUSADERS_PI_HAL_PIBUTTONS_H

#include <stdint.h>

#include "hal/Button.h"

#include "pi_hal/Gpio.h"

namespace pi_hal {

class PiButtons final : public hal::IButtonPort {
public:
  explicit PiButtons(IGpio& gpio);

  /// Claims every button line as a pulled-up input. False when any claim failed.
  bool begin();

  hal::PinLevel read(uint8_t channel) override;

  uint16_t readFailures() const { return failures_; }

private:
  IGpio& gpio_;
  uint16_t failures_;
};

} // namespace pi_hal

#endif // CRUSADERS_PI_HAL_PIBUTTONS_H
