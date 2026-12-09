#include "pi_hal/PiLcd.h"

#include "courtlogic/LcdProbe.h"

namespace pi_hal {

namespace {

// The PCF8574 backpack's bit layout (the de-facto standard every LCD backpack
// uses): data in the high nibble, then backlight, En, Rw, Rs.
constexpr uint8_t kRsBit = 0x01U;
constexpr uint8_t kEnBit = 0x04U;
constexpr uint8_t kBacklightBit = 0x08U;

// HD44780 commands.
constexpr uint8_t kClear = 0x01U;
constexpr uint8_t kEntryLeft = 0x06U;
constexpr uint8_t kDisplayOn = 0x0CU;
constexpr uint8_t kFunction4Bit2 = 0x28U;
constexpr uint8_t kSetDdram = 0x80U;

/// DDRAM row starts of a 20x4.
constexpr uint8_t kRowOffset[4] = {0x00U, 0x40U, 0x14U, 0x54U};

struct ProbeContext {
  PiLcd* lcd;
  II2cBus* bus;
};

bool addressAnswers(uint8_t address, void* context) {
  ProbeContext* probe = static_cast<ProbeContext*>(context);
  probe->lcd->idle();
  return probe->bus->probe(address);
}

/// The three bytes that clock one nibble in: set up, En high, En low.
void nibbleBytes(uint8_t data, uint8_t out[3]) {
  const uint8_t base = static_cast<uint8_t>(data | kBacklightBit);
  out[0] = base;
  out[1] = static_cast<uint8_t>(base | kEnBit);
  out[2] = base;
}

} // namespace

PiLcd::PiLcd(II2cBus& bus, IMicroClock& clock)
    : bus_(bus), clock_(clock), holdoff_(), idleHook_(nullptr), idleContext_(nullptr), idleAtMicros_(0U),
      requested_(0U), address_(0U), cellsPerPass_(8U), recoveries_(0U), glassLost_(true),
      errorSinceProbe_(true) {
}

void PiLcd::setIdleHook(IdleHook hook, void* context) {
  idleHook_ = hook;
  idleContext_ = context;
}

void PiLcd::idle() {
  if (idleHook_ == nullptr) {
    return;
  }
  const uint32_t now = clock_.micros();
  if (now - idleAtMicros_ < kIdleEveryMicros) {
    return;
  }
  idleAtMicros_ = now;
  idleHook_(idleContext_);
}

void PiLcd::wait(uint32_t us) {
  const uint32_t started = clock_.micros();
  idle();
  for (;;) {
    const uint32_t spent = clock_.micros() - started;
    if (spent >= us) {
      return;
    }
    const uint32_t left = us - spent;
    clock_.sleepUs(left < kIdleEveryMicros ? left : kIdleEveryMicros);
    idle();
  }
}

void PiLcd::begin() {
  // The HD44780 needs > 40 ms after VCC; the Pi's boot has normally covered it.
  wait(50000U);
  address_ = findAddress();
  if (address_ == 0U) {
    return;
  }
  initController();
  static_cast<void>(command(kClear));
  wait(2000U);
  glassLost_ = true;
}

void PiLcd::setAddress(uint8_t address) {
  if (address == requested_) {
    return;
  }
  requested_ = address;
  errorSinceProbe_ = true;
  holdoff_.noteTimeout();
}

uint8_t PiLcd::findAddress() {
  errorSinceProbe_ = false;
  ProbeContext context{this, &bus_};
  return courtlogic::probeLcdAddress(requested_, addressAnswers, &context);
}

bool PiLcd::nibble(uint8_t data) {
  idle();
  uint8_t bytes[3];
  nibbleBytes(data, bytes);
  if (!bus_.write(address_, bytes, sizeof(bytes))) {
    busError();
    return false;
  }
  return true;
}

bool PiLcd::send(uint8_t value, uint8_t mode) {
  idle();
  uint8_t bytes[6];
  nibbleBytes(static_cast<uint8_t>((value & 0xF0U) | mode), bytes);
  nibbleBytes(static_cast<uint8_t>(static_cast<uint8_t>(value << 4U) | mode), bytes + 3);
  if (!bus_.write(address_, bytes, sizeof(bytes))) {
    busError();
    return false;
  }
  return true;
}

bool PiLcd::command(uint8_t value) {
  const bool ok = send(value, 0U);
  clock_.sleepUs(40U); // commands need > 37 us to settle
  return ok;
}

void PiLcd::initController() {
  // The 4-bit reset sequence with the datasheet's own timing (~10 ms).
  static_cast<void>(nibble(0x30U));
  wait(4500U);
  static_cast<void>(nibble(0x30U));
  wait(4500U);
  static_cast<void>(nibble(0x30U));
  clock_.sleepUs(150U);
  static_cast<void>(nibble(0x20U));
  static_cast<void>(command(kFunction4Bit2));
  static_cast<void>(command(kDisplayOn));
  static_cast<void>(command(kEntryLeft));
}

void PiLcd::busError() {
  holdoff_.noteTimeout();
  errorSinceProbe_ = true;
  glassLost_ = true;
}

void PiLcd::recover() {
  if (recoveries_ < UINT16_MAX) {
    ++recoveries_;
  }
  address_ = findAddress();
  if (address_ != 0U) {
    initController();
  }
  glassLost_ = true;
}

bool PiLcd::ready() {
  if (!holdoff_.allow()) {
    return false;
  }
  if (holdoff_.takeResync()) {
    recover();
    return !holdoff_.holding() && address_ != 0U;
  }
  if (address_ == 0U) {
    // Nothing answered: keep looking, one probe per holdoff period, so a
    // backpack plugged back in (or a corrected LCDA) is found unaided.
    holdoff_.noteTimeout();
    return false;
  }
  return true;
}

bool PiLcd::writable() {
  return ready();
}

bool PiLcd::takeGlassLost() {
  const bool lost = glassLost_;
  glassLost_ = false;
  return lost;
}

void PiLcd::reinit() {
  if (address_ == 0U || holdoff_.holding()) {
    return;
  }
  if (errorSinceProbe_) {
    recover();
    return;
  }
  initController();
  glassLost_ = true;
}

void PiLcd::clear() {
  if (address_ == 0U || holdoff_.holding()) {
    return;
  }
  static_cast<void>(command(kClear));
  wait(2000U);
  glassLost_ = true;
}

void PiLcd::print(uint8_t row, uint8_t col, const char* text) {
  if (row >= hal::kDisplayRows || col >= hal::kDisplayCols || text == nullptr || address_ == 0U ||
      holdoff_.holding()) {
    return;
  }
  const uint32_t started = clock_.micros();
  if (!command(static_cast<uint8_t>(kSetDdram | (kRowOffset[row] + col)))) {
    return;
  }
  uint8_t c = col;
  uint8_t n = 0U;
  for (uint16_t i = 0U; text[i] != '\0' && c < hal::kDisplayCols; ++i) {
    if (!send(static_cast<uint8_t>(text[i]), kRsBit)) {
      return; // the holdoff and the re-sync take it from here
    }
    ++c;
    ++n;
  }
  // The budget follows the bus actually measured: cells that fit in 8 ms,
  // counting the cursor move as one.
  const uint32_t spent = clock_.micros() - started;
  const uint32_t perCell = spent / static_cast<uint32_t>(n + 1U);
  const uint32_t cells = perCell == 0U ? 80U : kPaintBudgetMicros / perCell;
  cellsPerPass_ = static_cast<uint8_t>(cells < 2U ? 2U : (cells > 80U ? 80U : cells));
}

} // namespace pi_hal
