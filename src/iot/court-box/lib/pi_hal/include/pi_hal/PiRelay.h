// hal::IRelayPort on the Pi's GPIO: four SSR inputs, one per court.
//
// THE SAFETY PROPERTY. A released relay is an output driven at its OFF level —
// never a floating input. The Mega left released relays as INPUTS because its
// pins reset to high-impedance and the coil board pulled them; a Pi line handed
// back as an input floats on a ~50 kOhm pull, and an SSR-40 DA's 3-32 V input
// is not something to leave to a pull resistor while this process is alive.
// When the process stops, shutdown() drives every channel OFF and then hands
// each line back with the pull-DOWN, so the SSRs stay off between processes, at
// boot and at shutdown (the wiring sheet's "SSRs must remain OFF during Pi boot,
// shutdown and faults").
//
// `begin()` claims all four lines already at the OFF level, so there is no
// moment where a line is an output at the wrong level.

#ifndef CRUSADERS_PI_HAL_PIRELAY_H
#define CRUSADERS_PI_HAL_PIRELAY_H

#include <stdint.h>

#include "hal/Relay.h"

#include "pi_hal/Gpio.h"
#include "pi_hal/PinMap.h"

namespace pi_hal {

/// Called on every change of a channel's commanded state (for the log).
typedef void (*RelayObserver)(uint8_t channel, bool on, bool high, void* context);

class PiRelay final : public hal::IRelayPort {
public:
  PiRelay(IGpio& gpio, hal::RelayPolarity polarity);

  /// Claims every relay line at its OFF level. False when any claim failed —
  /// a box that cannot hold a court dark must not start.
  bool begin();

  void set(uint8_t channel, bool on) override;
  bool isOn(uint8_t channel) const override;
  void allOff() override;
  void setPolarity(hal::RelayPolarity polarity) override;

  hal::RelayPolarity polarity() const override { return polarity_; }

  /// Every channel OFF, then each line handed back with the pull-down.
  void shutdown();

  /// GPIO writes that failed since boot.
  uint16_t writeFailures() const { return failures_; }

  void setObserver(RelayObserver observer, void* context);

private:
  void drive(uint8_t channel);

  IGpio& gpio_;
  hal::RelayPolarity polarity_;
  bool state_[hal::kRelayChannelCount];
  uint16_t failures_;
  RelayObserver observer_;
  void* observerContext_;
};

} // namespace pi_hal

#endif // CRUSADERS_PI_HAL_PIRELAY_H
