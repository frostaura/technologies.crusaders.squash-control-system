// hal::IDisplayPort for the 20x4 HD44780 behind a PCF8574 backpack, on the Pi's
// i2c-1 through the PCA9306 level shifter.
//
// A port of the Mega 3.0.0 driver (arduino_hal::LcdDisplay) to an injected bus:
// the same backpack bit layout, the same 4-bit init with the datasheet's timing,
// the same address probe order (courtlogic::probeLcdAddress, so `!CFG,LCDA` means
// what it meant), the same holdoff after a bus error and the same re-sync —
// re-probe, re-init, repaint every cell. What the Pi does not need is the Wire
// timeout and the bus-release bit-bang: the kernel's controller times out on its
// own and recovers the bus itself.
//
// One character is ONE bus transaction (both nibbles, each with its En pulse),
// so a row costs a fraction of the syscalls a nibble-per-call driver would.

#ifndef CRUSADERS_PI_HAL_PILCD_H
#define CRUSADERS_PI_HAL_PILCD_H

#include <stdint.h>

#include "hal/Display.h"

#include "courtlogic/DisplayHoldoff.h"
#include "pi_hal/I2c.h"

namespace pi_hal {

/// The paint budget per relay-half pass, as on the Mega.
inline constexpr uint32_t kPaintBudgetMicros = 8000UL;

/// How often a long wait lets the idle hook sample the buttons.
inline constexpr uint32_t kIdleEveryMicros = 500UL;

typedef void (*IdleHook)(void* context);

class PiLcd final : public hal::IDisplayPort {
public:
  PiLcd(II2cBus& bus, IMicroClock& clock);

  /// Probes for the backpack and initialises the panel. Leaves the glass marked
  /// lost, so the relay half paints every cell.
  void begin();

  void clear() override;
  void print(uint8_t row, uint8_t col, const char* text) override;

  bool writable() override;
  bool takeGlassLost() override;
  void reinit() override;

  uint8_t cellsPerPass() const override { return cellsPerPass_; }

  uint16_t timeouts() const override { return holdoff_.timeouts(); }

  uint16_t recoveries() const override { return recoveries_; }

  uint8_t address() const override { return address_; }

  void setAddress(uint8_t address) override;

  void setIdleHook(IdleHook hook, void* context);

  /// Runs the idle hook if one is due (also the probe's per-address hook).
  void idle();

  /// Has the bus answered at all since the last probe? For the boot log.
  bool found() const { return address_ != 0U; }

private:
  bool send(uint8_t value, uint8_t mode);
  bool nibble(uint8_t data);
  bool command(uint8_t value);
  uint8_t findAddress();
  void initController();
  void busError();
  bool ready();
  void recover();
  void wait(uint32_t us);

  II2cBus& bus_;
  IMicroClock& clock_;
  courtlogic::DisplayHoldoff holdoff_;
  IdleHook idleHook_;
  void* idleContext_;
  uint32_t idleAtMicros_;
  uint8_t requested_;
  uint8_t address_;
  uint8_t cellsPerPass_;
  uint16_t recoveries_;
  bool glassLost_;
  bool errorSinceProbe_;
};

} // namespace pi_hal

#endif // CRUSADERS_PI_HAL_PILCD_H
