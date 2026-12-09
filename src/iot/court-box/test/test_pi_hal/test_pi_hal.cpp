// Unity tests for lib/pi_hal — the Raspberry Pi 5 court box's drivers.
//
// What a host can prove about a Pi without one:
//   * THE WIRING. PinMap.h is checked against the bench sheet row by row, and
//     every BCM number against the 40-pin header's own BCM-to-pin table, so a
//     transposed pin is a red suite and not a court that lights from the wrong
//     button.
//   * THE RELAYS AND BUTTONS over a recording fake GPIO: claimed already OFF,
//     driven at the level the SSRs need, handed back pulled down.
//   * THE LCD's exact byte stream, decoded back into HD44780 commands and
//     characters, over a fake I2C bus — the init sequence, the DDRAM address of
//     every row, the address probe and the recovery after a bus error.
//   * THE LINK between the halves, under two threads.
//   * THE RECORDS on disk, the boot-state file, the MAC reader.
//   * THE HTTP CLIENT against a real listening socket in this process, and the
//     UART against a real pseudo-terminal: the actual syscalls, not a fake.
// What it cannot: the kernel's GPIO and I2C ioctls on RP1. Those are the
// go-live bench check (README.md, "Raspberry Pi 5").

#include <errno.h>
#include <fcntl.h>
#include <netinet/in.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <unistd.h>
#include <unity.h>

#include <atomic>
#include <string>
#include <thread>
#include <vector>

#include "pi_hal/BoardState.h"
#include "pi_hal/Gpio.h"
#include "pi_hal/HttpPost.h"
#include "pi_hal/I2c.h"
#include "pi_hal/LinkPipe.h"
#include "pi_hal/NetInfo.h"
#include "pi_hal/PiButtons.h"
#include "pi_hal/PiLcd.h"
#include "pi_hal/PiRelay.h"
#include "pi_hal/PinMap.h"
#include "pi_hal/PosixFiles.h"
#include "pi_hal/UartScanner.h"
#include "posix_hal/PosixClock.h"

namespace {

// --- fakes ---------------------------------------------------------------------------

struct FakeGpio final : pi_hal::IGpio {
  enum Mode : uint8_t { Unclaimed = 0U, Output, InputPullUp, ReleasedPullDown };

  Mode mode[64] = {};
  bool level[64] = {};
  int input[64] = {};
  std::vector<std::string> log;
  int failClaimOf = -1;
  bool failReads = false;

  bool claimOutput(uint8_t line, bool high) override {
    if (line == failClaimOf) {
      return false;
    }
    mode[line] = Output;
    level[line] = high;
    log.push_back("out " + std::to_string(line) + (high ? " H" : " L"));
    return true;
  }

  bool claimInputPullUp(uint8_t line) override {
    if (line == failClaimOf) {
      return false;
    }
    mode[line] = InputPullUp;
    input[line] = 1;
    log.push_back("in " + std::to_string(line));
    return true;
  }

  bool write(uint8_t line, bool high) override {
    if (mode[line] != Output) {
      return false;
    }
    level[line] = high;
    log.push_back("w " + std::to_string(line) + (high ? " H" : " L"));
    return true;
  }

  int read(uint8_t line) override { return failReads || mode[line] != InputPullUp ? -1 : input[line]; }

  void releaseToPullDown(uint8_t line) override {
    mode[line] = ReleasedPullDown;
    log.push_back("release " + std::to_string(line));
  }
};

struct FakeBus final : pi_hal::II2cBus {
  uint8_t present = 0x27U;
  bool failWrites = false;
  std::vector<std::vector<uint8_t>> writes;
  std::vector<uint8_t> probed;

  bool write(uint8_t address, const uint8_t* data, size_t len) override {
    if (failWrites || address != present) {
      return false;
    }
    writes.emplace_back(data, data + len);
    return true;
  }

  bool probe(uint8_t address) override {
    probed.push_back(address);
    return address == present;
  }
};

struct FakeMicros final : pi_hal::IMicroClock {
  uint32_t now = 0U;

  uint32_t micros() override { return now += 7U; }

  void sleepUs(uint32_t us) override { now += us; }
};

/// One decoded HD44780 transfer: RS and the byte (or a lone nibble).
struct Lcd {
  bool rs;
  uint8_t value;
  bool nibbleOnly;
};

/// Turns the bus transactions back into what the controller saw. A 3-byte
/// transaction is one nibble (the init sequence); a 6-byte one is a whole byte.
/// Every transaction must be set-up / En high / En low with the backlight on.
std::vector<Lcd> decode(const FakeBus& bus) {
  std::vector<Lcd> out;
  for (const auto& t : bus.writes) {
    TEST_ASSERT_TRUE(t.size() == 3U || t.size() == 6U);
    for (size_t i = 0; i < t.size(); i += 3U) {
      TEST_ASSERT_EQUAL_HEX8(t[i] | 0x04U, t[i + 1U]); // En pulse
      TEST_ASSERT_EQUAL_HEX8(t[i], t[i + 2U]);         // falling edge
      TEST_ASSERT_EQUAL_HEX8(0x08U, t[i] & 0x08U);     // backlight on
      TEST_ASSERT_EQUAL_HEX8(0x00U, t[i] & 0x04U);     // En low at set-up
    }
    if (t.size() == 3U) {
      out.push_back({false, static_cast<uint8_t>(t[0] & 0xF0U), true});
    } else {
      out.push_back(
          {(t[0] & 0x01U) != 0U, static_cast<uint8_t>((t[0] & 0xF0U) | ((t[3] & 0xF0U) >> 4U)), false});
    }
  }
  return out;
}

std::string makeTempDir() {
  char tmpl[] = "/tmp/pi_hal_test_XXXXXX";
  const char* dir = mkdtemp(tmpl);
  TEST_ASSERT_NOT_NULL(dir);
  return std::string(dir);
}

void writeText(const std::string& path, const char* text) {
  FILE* f = fopen(path.c_str(), "w");
  TEST_ASSERT_NOT_NULL(f);
  fputs(text, f);
  fclose(f);
}

// --- the wiring ------------------------------------------------------------------------

/// The Raspberry Pi 40-pin header: physical pin of each BCM GPIO 0-27.
constexpr uint8_t kHeaderPinOfBcm[28] = {27U, 28U, 3U,  5U,  7U,  29U, 31U, 26U, 24U, 21U,
                                         19U, 23U, 32U, 33U, 8U,  10U, 36U, 11U, 12U, 35U,
                                         38U, 40U, 15U, 16U, 18U, 22U, 37U, 13U};

void test_relays_are_the_wiring_sheet(void) {
  // "Court A GPIO17 physical pin 11 ... Court D GPIO23 physical pin 16"
  const pi_hal::Wire sheet[4] = {{17U, 11U}, {27U, 13U}, {22U, 15U}, {23U, 16U}};
  for (uint8_t i = 0; i < 4U; ++i) {
    TEST_ASSERT_EQUAL_UINT8(sheet[i].bcm, pi_hal::kRelayWires[i].bcm);
    TEST_ASSERT_EQUAL_UINT8(sheet[i].pin, pi_hal::kRelayWires[i].pin);
  }
}

void test_buttons_are_the_wiring_sheet_courts_then_15_30_45_60(void) {
  const pi_hal::Wire sheet[8] = {{5U, 29U},  {6U, 31U},  {13U, 33U}, {19U, 35U},
                                 {26U, 37U}, {16U, 36U}, {20U, 38U}, {21U, 40U}};
  for (uint8_t i = 0; i < 8U; ++i) {
    TEST_ASSERT_EQUAL_UINT8(sheet[i].bcm, pi_hal::kButtonWires[i].bcm);
    TEST_ASSERT_EQUAL_UINT8(sheet[i].pin, pi_hal::kButtonWires[i].pin);
  }
}

void test_every_wire_is_a_real_header_pin_used_once_and_none_is_reserved(void) {
  std::vector<pi_hal::Wire> all(pi_hal::kRelayWires, pi_hal::kRelayWires + 4);
  all.insert(all.end(), pi_hal::kButtonWires, pi_hal::kButtonWires + 8);
  bool used[28] = {};
  for (const pi_hal::Wire& w : all) {
    TEST_ASSERT_TRUE(w.bcm <= pi_hal::kMaxHeaderBcm);
    // The header's own table: the BCM number and the physical pin agree.
    TEST_ASSERT_EQUAL_UINT8(kHeaderPinOfBcm[w.bcm], w.pin);
    TEST_ASSERT_FALSE(used[w.bcm]);
    used[w.bcm] = true;
    // HAT EEPROM (0, 1), I2C (2, 3) and UART0 (14, 15) are never a relay or a button.
    TEST_ASSERT_TRUE(w.bcm != 0U && w.bcm != 1U && w.bcm != 2U && w.bcm != 3U && w.bcm != 14U &&
                     w.bcm != 15U);
  }
  TEST_ASSERT_EQUAL_STRING("/dev/ttyAMA0", pi_hal::kScannerDevice);
  TEST_ASSERT_EQUAL_STRING("/dev/i2c-1", pi_hal::kLcdBusDevice);
  TEST_ASSERT_EQUAL_UINT32(9600U, pi_hal::kScannerBaud);
}

// --- relays ------------------------------------------------------------------------------

void test_relays_are_claimed_already_off_for_the_active_high_ssrs(void) {
  FakeGpio gpio;
  pi_hal::PiRelay relay(gpio, hal::RelayPolarity::kActiveHigh);
  TEST_ASSERT_TRUE(relay.begin());
  const char* expected[4] = {"out 17 L", "out 27 L", "out 22 L", "out 23 L"};
  TEST_ASSERT_EQUAL_size_t(4U, gpio.log.size());
  for (size_t i = 0; i < 4U; ++i) {
    TEST_ASSERT_EQUAL_STRING(expected[i], gpio.log[i].c_str());
  }
  for (uint8_t c = 0; c < 4U; ++c) {
    TEST_ASSERT_FALSE(relay.isOn(c));
  }
}

void test_on_drives_high_and_off_drives_low_never_floating(void) {
  FakeGpio gpio;
  pi_hal::PiRelay relay(gpio, hal::RelayPolarity::kActiveHigh);
  TEST_ASSERT_TRUE(relay.begin());
  relay.set(2U, true); // court C
  TEST_ASSERT_TRUE(gpio.level[22]);
  TEST_ASSERT_TRUE(relay.isOn(2U));
  TEST_ASSERT_FALSE(gpio.level[17]);
  relay.set(2U, false);
  TEST_ASSERT_FALSE(gpio.level[22]);
  TEST_ASSERT_EQUAL(FakeGpio::Output, gpio.mode[22]); // OFF is a driven LOW, not an input
  relay.set(4U, true);                                // out of range: touches nothing
  TEST_ASSERT_FALSE(relay.isOn(4U));
  TEST_ASSERT_EQUAL_UINT16(0U, relay.writeFailures());
}

void test_active_low_polarity_inverts_every_level(void) {
  FakeGpio gpio;
  pi_hal::PiRelay relay(gpio, hal::RelayPolarity::kActiveLow);
  TEST_ASSERT_TRUE(relay.begin());
  TEST_ASSERT_TRUE(gpio.level[17]); // OFF is HIGH for a coil board
  relay.set(0U, true);
  TEST_ASSERT_FALSE(gpio.level[17]);
  relay.setPolarity(hal::RelayPolarity::kActiveHigh); // !CFG,RPOL re-drives at once
  TEST_ASSERT_TRUE(gpio.level[17]);
  TEST_ASSERT_FALSE(gpio.level[27]); // and an open relay is re-driven OFF at the new level
}

void test_shutdown_switches_everything_off_then_hands_each_line_back_pulled_down(void) {
  FakeGpio gpio;
  pi_hal::PiRelay relay(gpio, hal::RelayPolarity::kActiveHigh);
  TEST_ASSERT_TRUE(relay.begin());
  relay.set(0U, true);
  relay.set(3U, true);
  gpio.log.clear();
  relay.shutdown();
  for (uint8_t c = 0; c < 4U; ++c) {
    TEST_ASSERT_FALSE(relay.isOn(c));
    TEST_ASSERT_FALSE(gpio.level[pi_hal::kRelayWires[c].bcm]);
    TEST_ASSERT_EQUAL(FakeGpio::ReleasedPullDown, gpio.mode[pi_hal::kRelayWires[c].bcm]);
  }
  // OFF first, released after: never released while still driven HIGH.
  size_t lastWrite = 0U;
  size_t firstRelease = gpio.log.size();
  for (size_t i = 0; i < gpio.log.size(); ++i) {
    if (gpio.log[i].rfind("w ", 0) == 0) {
      lastWrite = i;
    }
    if (gpio.log[i].rfind("release", 0) == 0 && i < firstRelease) {
      firstRelease = i;
    }
  }
  TEST_ASSERT_TRUE(lastWrite < firstRelease);
}

void test_a_relay_line_that_cannot_be_claimed_refuses_to_start(void) {
  FakeGpio gpio;
  gpio.failClaimOf = 23;
  pi_hal::PiRelay relay(gpio, hal::RelayPolarity::kActiveHigh);
  TEST_ASSERT_FALSE(relay.begin());
}

struct Seen {
  int calls = 0;
  uint8_t channel = 0xFFU;
  bool on = false;
  bool high = false;
};

void observe(uint8_t channel, bool on, bool high, void* context) {
  Seen* s = static_cast<Seen*>(context);
  ++s->calls;
  s->channel = channel;
  s->on = on;
  s->high = high;
}

void test_the_observer_hears_changes_only(void) {
  FakeGpio gpio;
  pi_hal::PiRelay relay(gpio, hal::RelayPolarity::kActiveHigh);
  TEST_ASSERT_TRUE(relay.begin());
  Seen seen;
  relay.setObserver(observe, &seen);
  relay.set(1U, true);
  relay.set(1U, true);
  TEST_ASSERT_EQUAL_INT(1, seen.calls);
  TEST_ASSERT_EQUAL_UINT8(1U, seen.channel);
  TEST_ASSERT_TRUE(seen.on && seen.high);
  relay.allOff();
  TEST_ASSERT_EQUAL_INT(2, seen.calls);
  TEST_ASSERT_FALSE(seen.on || seen.high);
}

// --- buttons -----------------------------------------------------------------------------

void test_buttons_are_pulled_up_inputs_and_pressed_reads_low(void) {
  FakeGpio gpio;
  pi_hal::PiButtons buttons(gpio);
  TEST_ASSERT_TRUE(buttons.begin());
  for (uint8_t i = 0; i < 8U; ++i) {
    TEST_ASSERT_EQUAL(FakeGpio::InputPullUp, gpio.mode[pi_hal::kButtonWires[i].bcm]);
    TEST_ASSERT_EQUAL(hal::kButtonReleasedLevel, buttons.read(i));
  }
  gpio.input[26] = 0; // the 15-minute key, to ground
  TEST_ASSERT_EQUAL(hal::kButtonPressedLevel, buttons.read(4U));
  TEST_ASSERT_EQUAL(hal::kButtonReleasedLevel, buttons.read(5U));
  TEST_ASSERT_EQUAL(hal::kButtonReleasedLevel, buttons.read(8U)); // out of range
}

void test_a_button_that_cannot_be_read_never_looks_pressed(void) {
  FakeGpio gpio;
  pi_hal::PiButtons buttons(gpio);
  TEST_ASSERT_TRUE(buttons.begin());
  gpio.input[5] = 0;
  gpio.failReads = true;
  TEST_ASSERT_EQUAL(hal::kButtonReleasedLevel, buttons.read(0U));
  TEST_ASSERT_EQUAL_UINT16(1U, buttons.readFailures());
}

// --- the LCD -----------------------------------------------------------------------------

void test_the_lcd_probes_0x27_first_and_finds_a_0x3f_backpack(void) {
  FakeBus bus;
  bus.present = 0x3FU;
  FakeMicros clock;
  pi_hal::PiLcd lcd(bus, clock);
  lcd.begin();
  TEST_ASSERT_EQUAL_HEX8(0x3FU, lcd.address());
  TEST_ASSERT_TRUE(bus.probed.size() >= 2U);
  TEST_ASSERT_EQUAL_HEX8(0x27U, bus.probed[0]);
  TEST_ASSERT_EQUAL_HEX8(0x3FU, bus.probed[1]);
}

void test_the_lcd_init_is_the_hd44780_4_bit_sequence(void) {
  FakeBus bus;
  FakeMicros clock;
  pi_hal::PiLcd lcd(bus, clock);
  lcd.begin();
  const std::vector<Lcd> seen = decode(bus);
  TEST_ASSERT_EQUAL_size_t(8U, seen.size());
  const uint8_t nibbles[4] = {0x30U, 0x30U, 0x30U, 0x20U};
  for (size_t i = 0; i < 4U; ++i) {
    TEST_ASSERT_TRUE(seen[i].nibbleOnly);
    TEST_ASSERT_EQUAL_HEX8(nibbles[i], seen[i].value);
  }
  const uint8_t commands[4] = {0x28U, 0x0CU, 0x06U, 0x01U}; // 4-bit 2-line, on, entry, clear
  for (size_t i = 0; i < 4U; ++i) {
    TEST_ASSERT_FALSE(seen[4 + i].nibbleOnly);
    TEST_ASSERT_FALSE(seen[4 + i].rs);
    TEST_ASSERT_EQUAL_HEX8(commands[i], seen[4 + i].value);
  }
  TEST_ASSERT_TRUE(lcd.takeGlassLost()); // every cell is to be painted
  TEST_ASSERT_FALSE(lcd.takeGlassLost());
}

void test_each_row_lands_at_its_20x4_ddram_address(void) {
  const uint8_t rowStart[4] = {0x00U, 0x40U, 0x14U, 0x54U};
  for (uint8_t row = 0; row < 4U; ++row) {
    FakeBus bus;
    FakeMicros clock;
    pi_hal::PiLcd lcd(bus, clock);
    lcd.begin();
    bus.writes.clear();
    TEST_ASSERT_TRUE(lcd.writable());
    lcd.print(row, 3U, "AB");
    const std::vector<Lcd> seen = decode(bus);
    TEST_ASSERT_EQUAL_size_t(3U, seen.size());
    TEST_ASSERT_FALSE(seen[0].rs);
    TEST_ASSERT_EQUAL_HEX8(0x80U | (rowStart[row] + 3U), seen[0].value);
    TEST_ASSERT_TRUE(seen[1].rs && seen[2].rs);
    TEST_ASSERT_EQUAL_HEX8('A', seen[1].value);
    TEST_ASSERT_EQUAL_HEX8('B', seen[2].value);
  }
}

void test_text_past_column_20_is_dropped_not_wrapped(void) {
  FakeBus bus;
  FakeMicros clock;
  pi_hal::PiLcd lcd(bus, clock);
  lcd.begin();
  bus.writes.clear();
  lcd.print(0U, 18U, "XYZ");
  TEST_ASSERT_EQUAL_size_t(3U, decode(bus).size()); // the cursor move and two characters
  bus.writes.clear();
  lcd.print(4U, 0U, "NO"); // no fifth row
  lcd.print(0U, 20U, "NO");
  TEST_ASSERT_EQUAL_size_t(0U, bus.writes.size());
}

void test_no_backpack_means_no_writes_and_a_glass_that_is_never_writable(void) {
  FakeBus bus;
  bus.present = 0x00U;
  FakeMicros clock;
  pi_hal::PiLcd lcd(bus, clock);
  lcd.begin();
  TEST_ASSERT_EQUAL_HEX8(0x00U, lcd.address());
  TEST_ASSERT_FALSE(lcd.found());
  TEST_ASSERT_FALSE(lcd.writable());
  lcd.print(0U, 0U, "HELLO");
  TEST_ASSERT_EQUAL_size_t(0U, bus.writes.size());
}

void test_a_bus_error_loses_the_glass_holds_off_and_recovers_by_reinit(void) {
  FakeBus bus;
  FakeMicros clock;
  pi_hal::PiLcd lcd(bus, clock);
  lcd.begin();
  static_cast<void>(lcd.takeGlassLost());
  bus.failWrites = true;
  lcd.print(1U, 0U, "LOST");
  TEST_ASSERT_TRUE(lcd.takeGlassLost());
  TEST_ASSERT_TRUE(lcd.timeouts() >= 1U);
  bus.failWrites = false;
  bus.writes.clear();
  bool recovered = false;
  for (int pass = 0; pass < 200 && !recovered; ++pass) {
    recovered = lcd.writable();
  }
  TEST_ASSERT_TRUE(recovered);
  TEST_ASSERT_TRUE(lcd.recoveries() >= 1U);
  // The recovery re-ran the init (it starts with the 0x30 nibble) and lost the glass.
  const std::vector<Lcd> seen = decode(bus);
  TEST_ASSERT_TRUE(!seen.empty() && seen[0].nibbleOnly && seen[0].value == 0x30U);
  TEST_ASSERT_TRUE(lcd.takeGlassLost());
}

void test_a_forced_address_is_driven_alone(void) {
  FakeBus bus;
  bus.present = 0x3FU;
  FakeMicros clock;
  pi_hal::PiLcd lcd(bus, clock);
  lcd.setAddress(0x3FU); // !CFG,LCDA,63
  lcd.begin();
  TEST_ASSERT_EQUAL_HEX8(0x3FU, lcd.address());
  TEST_ASSERT_EQUAL_HEX8(0x3FU, bus.probed[0]);
}

// --- the link ----------------------------------------------------------------------------

void test_the_link_carries_bytes_both_ways_in_order(void) {
  pi_hal::LinkPipe pipe;
  const char* down = "!ON,C,2700*00\n";
  const char* up = "!STATE,4,0,0,2700,0*00\n";
  TEST_ASSERT_EQUAL_size_t(strlen(down),
                           pipe.bridgeEnd().write(reinterpret_cast<const uint8_t*>(down), strlen(down)));
  TEST_ASSERT_EQUAL_size_t(strlen(up),
                           pipe.relayEnd().write(reinterpret_cast<const uint8_t*>(up), strlen(up)));
  std::string atRelay;
  std::string atBridge;
  uint8_t b = 0U;
  while (pipe.relayEnd().read(b)) {
    atRelay.push_back(static_cast<char>(b));
  }
  while (pipe.bridgeEnd().read(b)) {
    atBridge.push_back(static_cast<char>(b));
  }
  TEST_ASSERT_EQUAL_STRING(down, atRelay.c_str());
  TEST_ASSERT_EQUAL_STRING(up, atBridge.c_str());
  TEST_ASSERT_TRUE(pipe.relayEnd().connected() && pipe.bridgeEnd().connected());
}

void test_a_full_ring_takes_what_fits_and_counts_the_overrun(void) {
  pi_hal::LinkPipe pipe;
  std::vector<uint8_t> big(pi_hal::kLinkRingBytes + 100U, 0x41U);
  TEST_ASSERT_EQUAL_size_t(pi_hal::kLinkRingBytes, pipe.bridgeEnd().writable());
  TEST_ASSERT_EQUAL_size_t(pi_hal::kLinkRingBytes, pipe.bridgeEnd().write(big.data(), big.size()));
  TEST_ASSERT_EQUAL_size_t(0U, pipe.bridgeEnd().writable());
  TEST_ASSERT_EQUAL_UINT16(1U, pipe.relayEnd().rxOverruns());
  TEST_ASSERT_EQUAL_UINT16(0U, pipe.bridgeEnd().rxOverruns());
}

void test_the_link_is_lossless_between_two_threads(void) {
  pi_hal::LinkPipe pipe;
  constexpr uint32_t kBytes = 200000U;
  std::atomic<bool> ok(true);
  std::thread producer([&]() {
    uint32_t sent = 0U;
    while (sent < kBytes) {
      uint8_t chunk[97];
      size_t n = 0U;
      for (; n < sizeof(chunk) && sent + n < kBytes; ++n) {
        chunk[n] = static_cast<uint8_t>((sent + n) * 31U);
      }
      size_t done = 0U;
      while (done < n) {
        done += pipe.bridgeEnd().write(chunk + done, n - done);
      }
      sent += static_cast<uint32_t>(n);
    }
  });
  uint32_t got = 0U;
  while (got < kBytes) {
    uint8_t b = 0U;
    if (pipe.relayEnd().read(b)) {
      if (b != static_cast<uint8_t>(got * 31U)) {
        ok = false;
      }
      ++got;
    }
  }
  producer.join();
  TEST_ASSERT_TRUE(ok.load());
}

// --- records -------------------------------------------------------------------------------

void test_files_write_atomically_and_read_back(void) {
  const std::string root = makeTempDir();
  pi_hal::PosixFiles files;
  TEST_ASSERT_TRUE(files.mount(root.c_str()));
  const char a[] = "HEAD";
  const char b[] = "-body";
  const bridgelogic::Part parts[2] = {{const_cast<char*>(a), 4U}, {const_cast<char*>(b), 5U}};
  TEST_ASSERT_TRUE(files.write("/st/beat.bin", parts, 2U));
  TEST_ASSERT_EQUAL_UINT32(9U, files.size("/st/beat.bin"));
  char out[16] = {};
  TEST_ASSERT_EQUAL_size_t(9U, files.read("/st/beat.bin", 0U, out, sizeof(out)));
  TEST_ASSERT_EQUAL_STRING("HEAD-body", out);
  memset(out, 0, sizeof(out));
  TEST_ASSERT_EQUAL_size_t(4U, files.read("/st/beat.bin", 5U, out, sizeof(out)));
  TEST_ASSERT_EQUAL_STRING("body", out);
  struct stat st;
  TEST_ASSERT_NOT_EQUAL(0, stat((root + "/st/beat.bin.tmp").c_str(), &st)); // no temp left behind
  files.remove("/st/beat.bin");
  TEST_ASSERT_EQUAL_UINT32(0U, files.size("/st/beat.bin"));
  TEST_ASSERT_EQUAL_size_t(0U, files.read("/st/beat.bin", 0U, out, sizeof(out)));
}

void test_a_streamed_file_appears_only_when_kept(void) {
  const std::string root = makeTempDir();
  pi_hal::PosixFiles files;
  TEST_ASSERT_TRUE(files.mount(root.c_str()));
  TEST_ASSERT_TRUE(files.begin("/st/events.bin"));
  TEST_ASSERT_TRUE(files.append("abc", 3U));
  TEST_ASSERT_EQUAL_UINT32(0U, files.size("/st/events.bin")); // nothing visible yet
  TEST_ASSERT_TRUE(files.end(true));
  TEST_ASSERT_EQUAL_UINT32(3U, files.size("/st/events.bin"));
  TEST_ASSERT_TRUE(files.begin("/st/events.bin"));
  TEST_ASSERT_TRUE(files.append("discarded", 9U));
  TEST_ASSERT_TRUE(files.end(false));
  TEST_ASSERT_EQUAL_UINT32(3U, files.size("/st/events.bin")); // the old one stands
}

void test_a_path_outside_the_root_is_refused(void) {
  const std::string root = makeTempDir();
  pi_hal::PosixFiles files;
  TEST_ASSERT_TRUE(files.mount(root.c_str()));
  const bridgelogic::Part part = {const_cast<char*>("x"), 1U};
  TEST_ASSERT_FALSE(files.write("/../escape", &part, 1U));
  TEST_ASSERT_FALSE(files.write("relative", &part, 1U));
}

// --- boot state ---------------------------------------------------------------------------

void test_boot_state_tells_power_on_from_restart_and_why_the_last_run_ended(void) {
  const std::string dir = makeTempDir();
  const std::string bootId = dir + "/boot_id";
  writeText(bootId, "11111111-2222-3333-4444-555555555555\n");
  {
    pi_hal::BoardState s;
    TEST_ASSERT_TRUE(s.begin(dir.c_str(), bootId.c_str()));
    TEST_ASSERT_TRUE(s.powerOn());
    TEST_ASSERT_EQUAL_STRING("power_on", s.resetWord());
    s.recordExit(pi_hal::ExitWord::External); // docker stop
  }
  {
    pi_hal::BoardState s;
    TEST_ASSERT_TRUE(s.begin(dir.c_str(), bootId.c_str()));
    TEST_ASSERT_FALSE(s.powerOn());
    TEST_ASSERT_EQUAL_STRING("external", s.resetWord());
    s.recordExit(pi_hal::ExitWord::Software); // the bridge asked
  }
  {
    pi_hal::BoardState s;
    TEST_ASSERT_TRUE(s.begin(dir.c_str(), bootId.c_str()));
    TEST_ASSERT_EQUAL_STRING("software", s.resetWord());
    // no recordExit: a crash
  }
  {
    pi_hal::BoardState s;
    TEST_ASSERT_TRUE(s.begin(dir.c_str(), bootId.c_str()));
    TEST_ASSERT_FALSE(s.powerOn());
    TEST_ASSERT_EQUAL_STRING("exception", s.resetWord());
  }
  writeText(bootId, "99999999-2222-3333-4444-555555555555\n"); // a reboot
  {
    pi_hal::BoardState s;
    TEST_ASSERT_TRUE(s.begin(dir.c_str(), bootId.c_str()));
    TEST_ASSERT_TRUE(s.powerOn());
    TEST_ASSERT_EQUAL_STRING("power_on", s.resetWord());
  }
  {
    // A data directory nobody has made yet is made, not refused.
    const std::string fresh = dir + "/not-yet";
    pi_hal::BoardState s;
    TEST_ASSERT_TRUE(s.begin(fresh.c_str(), bootId.c_str()));
    struct stat st;
    TEST_ASSERT_EQUAL_INT(0, stat((fresh + "/boardstate").c_str(), &st));
  }
  const uint64_t a = pi_hal::BoardState::bootMs();
  usleep(2000);
  TEST_ASSERT_TRUE(pi_hal::BoardState::bootMs() >= a + 1U);
}

// --- the MAC --------------------------------------------------------------------------------

void test_mac_text_in_either_spelling(void) {
  uint8_t mac[6] = {};
  TEST_ASSERT_TRUE(pi_hal::parseMac("d8:3a:DD:01:02:ff", mac));
  const uint8_t want[6] = {0xD8U, 0x3AU, 0xDDU, 0x01U, 0x02U, 0xFFU};
  TEST_ASSERT_EQUAL_HEX8_ARRAY(want, mac, 6);
  TEST_ASSERT_TRUE(pi_hal::parseMac("d83add0102ff", mac));
  TEST_ASSERT_EQUAL_HEX8_ARRAY(want, mac, 6);
  TEST_ASSERT_FALSE(pi_hal::parseMac("d8:3a:dd:01:02", mac));
  TEST_ASSERT_FALSE(pi_hal::parseMac("d8:3a:dd:01:02:ff:00", mac));
  TEST_ASSERT_FALSE(pi_hal::parseMac("zz:3a:dd:01:02:ff", mac));
  TEST_ASSERT_FALSE(pi_hal::parseMac(nullptr, mac));
}

void test_the_interface_mac_skips_an_all_zero_one(void) {
  const std::string sys = makeTempDir();
  mkdir((sys + "/eth0").c_str(), 0700);
  mkdir((sys + "/wlan0").c_str(), 0700);
  mkdir((sys + "/lo").c_str(), 0700);
  writeText(sys + "/eth0/address", "00:00:00:00:00:00\n");
  writeText(sys + "/wlan0/address", "2c:cf:67:aa:bb:cc\n");
  writeText(sys + "/lo/address", "00:00:00:00:00:00\n");
  uint8_t mac[6] = {};
  TEST_ASSERT_TRUE(pi_hal::readInterfaceMac(mac, sys.c_str()));
  const uint8_t want[6] = {0x2CU, 0xCFU, 0x67U, 0xAAU, 0xBBU, 0xCCU};
  TEST_ASSERT_EQUAL_HEX8_ARRAY(want, mac, 6);
  const std::string empty = makeTempDir();
  TEST_ASSERT_FALSE(pi_hal::readInterfaceMac(mac, empty.c_str()));
}

// --- HTTP: the URL and the reader ----------------------------------------------------------------

void test_urls_are_devnets_shape(void) {
  pi_hal::HttpUrl u;
  TEST_ASSERT_TRUE(pi_hal::parseHttpUrl("http://192.168.1.10:8088/api/v1/device/heartbeat", u));
  TEST_ASSERT_EQUAL_STRING("192.168.1.10", u.host);
  TEST_ASSERT_EQUAL_UINT16(8088U, u.port);
  TEST_ASSERT_EQUAL_STRING("/api/v1/device/heartbeat", u.path);
  TEST_ASSERT_TRUE(pi_hal::parseHttpUrl("http://gateway", u));
  TEST_ASSERT_EQUAL_UINT16(80U, u.port);
  TEST_ASSERT_EQUAL_STRING("/", u.path);
  TEST_ASSERT_FALSE(pi_hal::parseHttpUrl("https://example.com", u));
  TEST_ASSERT_FALSE(pi_hal::parseHttpUrl("http://", u));
  TEST_ASSERT_FALSE(pi_hal::parseHttpUrl("http://host:0/x", u));
  TEST_ASSERT_FALSE(pi_hal::parseHttpUrl("http://host:70000/x", u));
  TEST_ASSERT_FALSE(pi_hal::parseHttpUrl("http://host:80x/x", u));
}

size_t feedAll(pi_hal::HttpResponseReader& r, const char* text, bool byteAtATime) {
  const size_t n = strlen(text);
  if (byteAtATime) {
    for (size_t i = 0; i < n; ++i) {
      TEST_ASSERT_TRUE(r.feed(reinterpret_cast<const uint8_t*>(text + i), 1U));
    }
  } else {
    TEST_ASSERT_TRUE(r.feed(reinterpret_cast<const uint8_t*>(text), n));
  }
  return n;
}

void test_the_reader_keeps_a_whole_body_fed_any_way(void) {
  for (int way = 0; way < 2; ++way) {
    char out[32];
    pi_hal::HttpResponseReader r(out, sizeof(out), true);
    feedAll(r, "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\ncontent-length: 11\r\n\r\n{\"ok\":true}",
            way == 1);
    TEST_ASSERT_TRUE(r.headersDone());
    TEST_ASSERT_TRUE(r.complete());
    TEST_ASSERT_EQUAL_INT(200, r.status());
    TEST_ASSERT_EQUAL_size_t(11U, r.bodyLength());
    out[r.bodyLength()] = '\0';
    TEST_ASSERT_EQUAL_STRING("{\"ok\":true}", out);
  }
}

void test_empty_not_half_too_big_or_cut_short(void) {
  char out[8];
  pi_hal::HttpResponseReader big(out, sizeof(out), true);
  feedAll(big, "HTTP/1.0 200 OK\r\nContent-Length: 8\r\n\r\n12345678", false);
  TEST_ASSERT_EQUAL_size_t(0U, big.bodyLength()); // at the buffer: refused
  pi_hal::HttpResponseReader cut(out, sizeof(out), true);
  feedAll(cut, "HTTP/1.0 200 OK\r\nContent-Length: 5\r\n\r\n123", false);
  cut.finish();
  TEST_ASSERT_FALSE(cut.complete());
  TEST_ASSERT_EQUAL_size_t(0U, cut.bodyLength()); // cut short: nothing
  pi_hal::HttpResponseReader undeclared(out, sizeof(out), true);
  feedAll(undeclared, "HTTP/1.0 200 OK\r\n\r\n0123456789", false);
  undeclared.finish();
  TEST_ASSERT_EQUAL_size_t(0U, undeclared.bodyLength()); // longer than the buffer
  pi_hal::HttpResponseReader garbage(out, sizeof(out), true);
  TEST_ASSERT_FALSE(garbage.feed(reinterpret_cast<const uint8_t*>("<html>\r\n\r\n"), 10U));
}

// --- HTTP: a real socket ------------------------------------------------------------------------

/// A one-connection-at-a-time HTTP server on 127.0.0.1, in this process.
class TestServer {
public:
  /// `delayMs` before answering; an empty `reply` never answers.
  TestServer(std::string reply, int delayMs = 0) : reply_(std::move(reply)), delayMs_(delayMs) {
    fd_ = socket(AF_INET, SOCK_STREAM, 0);
    TEST_ASSERT_TRUE(fd_ >= 0);
    int one = 1;
    setsockopt(fd_, SOL_SOCKET, SO_REUSEADDR, &one, sizeof(one));
    sockaddr_in addr;
    memset(&addr, 0, sizeof(addr));
    addr.sin_family = AF_INET;
    addr.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    addr.sin_port = 0;
    TEST_ASSERT_EQUAL_INT(0, bind(fd_, reinterpret_cast<sockaddr*>(&addr), sizeof(addr)));
    TEST_ASSERT_EQUAL_INT(0, listen(fd_, 4));
    socklen_t len = sizeof(addr);
    getsockname(fd_, reinterpret_cast<sockaddr*>(&addr), &len);
    port_ = ntohs(addr.sin_port);
    thread_ = std::thread([this]() { serve(); });
  }

  ~TestServer() {
    shutdown(fd_, SHUT_RDWR);
    close(fd_);
    thread_.join();
  }

  uint16_t port() const { return port_; }

  std::string request() const { return request_; }

private:
  void serve() {
    const int c = accept(fd_, nullptr, nullptr);
    if (c < 0) {
      return;
    }
    char buf[4096];
    std::string got;
    size_t need = std::string::npos;
    while (need == std::string::npos || got.size() < need) {
      const ssize_t n = recv(c, buf, sizeof(buf), 0);
      if (n <= 0) {
        break;
      }
      got.append(buf, static_cast<size_t>(n));
      const size_t end = got.find("\r\n\r\n");
      if (end != std::string::npos && need == std::string::npos) {
        const size_t cl = got.find("Content-Length: ");
        const size_t len = cl == std::string::npos ? 0U : strtoul(got.c_str() + cl + 16U, nullptr, 10);
        need = end + 4U + len;
      }
    }
    request_ = got;
    if (delayMs_ > 0) {
      usleep(static_cast<useconds_t>(delayMs_) * 1000U);
    }
    if (!reply_.empty()) {
      send(c, reply_.data(), reply_.size(), 0);
    }
    close(c);
  }

  std::string reply_;
  int delayMs_;
  int fd_ = -1;
  uint16_t port_ = 0U;
  std::string request_;
  std::thread thread_;
};

std::string urlFor(uint16_t port) {
  return "http://127.0.0.1:" + std::to_string(port) + "/api/v1/device/heartbeat";
}

void test_a_post_carries_the_key_and_the_body_and_reads_a_2xx(void) {
  TestServer server(
      "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: 13\r\n\r\n{\"court\":[1]}");
  posix_hal::PosixClock clock;
  char out[64];
  const pi_hal::HttpResult r =
      pi_hal::httpPost(pi_hal::HttpRequest{urlFor(server.port()).c_str(), "Bearer abc123", "{\"mac\":\"x\"}",
                                           out, sizeof(out), false},
                       clock, clock.nowMs() + 3000U);
  TEST_ASSERT_EQUAL_INT(200, r.status);
  TEST_ASSERT_EQUAL_STRING("{\"court\":[1]}", out);
  const std::string req = server.request();
  TEST_ASSERT_TRUE(req.rfind("POST /api/v1/device/heartbeat HTTP/1.0\r\n", 0) == 0);
  TEST_ASSERT_TRUE(req.find("Authorization: Bearer abc123\r\n") != std::string::npos);
  TEST_ASSERT_TRUE(req.find("Content-Type: application/json\r\n") != std::string::npos);
  TEST_ASSERT_TRUE(req.find("Connection: close\r\n") != std::string::npos);
  TEST_ASSERT_TRUE(req.size() >= 11U && req.compare(req.size() - 11U, 11U, "{\"mac\":\"x\"}") == 0);
}

void test_a_refusal_body_is_read_only_when_asked(void) {
  const std::string reply = "HTTP/1.1 401 Unauthorized\r\nContent-Length: 15\r\n\r\n{\"error\":\"key\"}";
  posix_hal::PosixClock clock;
  char out[64];
  {
    TestServer server(reply);
    const pi_hal::HttpResult r = pi_hal::httpPost(
        pi_hal::HttpRequest{urlFor(server.port()).c_str(), "Bearer k", "{}", out, sizeof(out), false}, clock,
        clock.nowMs() + 3000U);
    TEST_ASSERT_EQUAL_INT(401, r.status);
    TEST_ASSERT_EQUAL_STRING("", out);
  }
  {
    TestServer server(reply);
    const pi_hal::HttpResult r = pi_hal::httpPost(
        pi_hal::HttpRequest{urlFor(server.port()).c_str(), "Bearer k", "{}", out, sizeof(out), true}, clock,
        clock.nowMs() + 3000U);
    TEST_ASSERT_EQUAL_INT(401, r.status);
    TEST_ASSERT_EQUAL_STRING("{\"error\":\"key\"}", out);
  }
}

void test_an_answer_too_big_for_the_buffer_is_empty_not_half(void) {
  TestServer server("HTTP/1.1 200 OK\r\nContent-Length: 40\r\n\r\n0123456789012345678901234567890123456789");
  posix_hal::PosixClock clock;
  char out[16];
  const pi_hal::HttpResult r = pi_hal::httpPost(
      pi_hal::HttpRequest{urlFor(server.port()).c_str(), "Bearer k", "{}", out, sizeof(out), false}, clock,
      clock.nowMs() + 3000U);
  TEST_ASSERT_EQUAL_INT(200, r.status);
  TEST_ASSERT_EQUAL_size_t(0U, r.bodyLength);
  TEST_ASSERT_EQUAL_STRING("", out);
}

void test_a_server_that_never_answers_is_no_answer_inside_the_budget(void) {
  TestServer server("", 1500);
  posix_hal::PosixClock clock;
  char out[16];
  const uint32_t start = clock.nowMs();
  const pi_hal::HttpResult r = pi_hal::httpPost(
      pi_hal::HttpRequest{urlFor(server.port()).c_str(), "Bearer k", "{}", out, sizeof(out), false}, clock,
      start + 300U);
  const uint32_t spent = clock.nowMs() - start;
  TEST_ASSERT_EQUAL_INT(0, r.status);
  TEST_ASSERT_TRUE(spent >= 250U && spent < 1200U);
}

void test_nobody_listening_is_no_answer(void) {
  uint16_t port = 0U;
  {
    TestServer probe("x");
    port = probe.port();
    // connect once so the server thread exits, freeing the port
    const int c = socket(AF_INET, SOCK_STREAM, 0);
    sockaddr_in addr;
    memset(&addr, 0, sizeof(addr));
    addr.sin_family = AF_INET;
    addr.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    addr.sin_port = htons(port);
    connect(c, reinterpret_cast<sockaddr*>(&addr), sizeof(addr));
    shutdown(c, SHUT_WR);
    close(c);
  }
  posix_hal::PosixClock clock;
  char out[16];
  const pi_hal::HttpResult r =
      pi_hal::httpPost(pi_hal::HttpRequest{urlFor(port).c_str(), "Bearer k", "{}", out, sizeof(out), false},
                       clock, clock.nowMs() + 1000U);
  TEST_ASSERT_EQUAL_INT(0, r.status);
}

// --- the UART, over a real pseudo-terminal --------------------------------------------------------

void test_the_scanner_reads_a_line_from_a_real_tty_and_rebauds(void) {
  const int master = posix_openpt(O_RDWR | O_NOCTTY);
  TEST_ASSERT_TRUE(master >= 0);
  TEST_ASSERT_EQUAL_INT(0, grantpt(master));
  TEST_ASSERT_EQUAL_INT(0, unlockpt(master));
  const char* slave = ptsname(master);
  TEST_ASSERT_NOT_NULL(slave);
  pi_hal::UartScanner scanner;
  TEST_ASSERT_TRUE(scanner.open(slave, 9600U));
  TEST_ASSERT_EQUAL_UINT32(9600U, scanner.baud());
  uint8_t b = 0U;
  TEST_ASSERT_FALSE(scanner.read(b)); // nothing yet, and it did not block
  const char line[] = "ABCDEF123456\r";
  TEST_ASSERT_EQUAL_INT(static_cast<int>(sizeof(line) - 1U),
                        static_cast<int>(write(master, line, sizeof(line) - 1U)));
  std::string got;
  for (int tries = 0; tries < 200 && got.size() < sizeof(line) - 1U; ++tries) {
    while (scanner.read(b)) {
      got.push_back(static_cast<char>(b));
    }
    usleep(1000);
  }
  TEST_ASSERT_EQUAL_STRING(line, got.c_str()); // raw: the \r arrives untranslated
  scanner.setBaud(19200U);
  TEST_ASSERT_EQUAL_UINT32(19200U, scanner.baud());
  scanner.setBaud(12345U); // not a rate: ignored, the port keeps working
  TEST_ASSERT_EQUAL_UINT32(19200U, scanner.baud());
  scanner.close();
  close(master);
  TEST_ASSERT_FALSE(scanner.open("/dev/does-not-exist-tty", 9600U));
  uint32_t speed = 0U;
  TEST_ASSERT_FALSE(pi_hal::UartScanner::speedFor(12345U, speed));
  TEST_ASSERT_TRUE(pi_hal::UartScanner::speedFor(115200U, speed));
}

} // namespace

void setUp(void) {
}

void tearDown(void) {
}

int main(int, char**) {
  UNITY_BEGIN();
  RUN_TEST(test_relays_are_the_wiring_sheet);
  RUN_TEST(test_buttons_are_the_wiring_sheet_courts_then_15_30_45_60);
  RUN_TEST(test_every_wire_is_a_real_header_pin_used_once_and_none_is_reserved);
  RUN_TEST(test_relays_are_claimed_already_off_for_the_active_high_ssrs);
  RUN_TEST(test_on_drives_high_and_off_drives_low_never_floating);
  RUN_TEST(test_active_low_polarity_inverts_every_level);
  RUN_TEST(test_shutdown_switches_everything_off_then_hands_each_line_back_pulled_down);
  RUN_TEST(test_a_relay_line_that_cannot_be_claimed_refuses_to_start);
  RUN_TEST(test_the_observer_hears_changes_only);
  RUN_TEST(test_buttons_are_pulled_up_inputs_and_pressed_reads_low);
  RUN_TEST(test_a_button_that_cannot_be_read_never_looks_pressed);
  RUN_TEST(test_the_lcd_probes_0x27_first_and_finds_a_0x3f_backpack);
  RUN_TEST(test_the_lcd_init_is_the_hd44780_4_bit_sequence);
  RUN_TEST(test_each_row_lands_at_its_20x4_ddram_address);
  RUN_TEST(test_text_past_column_20_is_dropped_not_wrapped);
  RUN_TEST(test_no_backpack_means_no_writes_and_a_glass_that_is_never_writable);
  RUN_TEST(test_a_bus_error_loses_the_glass_holds_off_and_recovers_by_reinit);
  RUN_TEST(test_a_forced_address_is_driven_alone);
  RUN_TEST(test_the_link_carries_bytes_both_ways_in_order);
  RUN_TEST(test_a_full_ring_takes_what_fits_and_counts_the_overrun);
  RUN_TEST(test_the_link_is_lossless_between_two_threads);
  RUN_TEST(test_files_write_atomically_and_read_back);
  RUN_TEST(test_a_streamed_file_appears_only_when_kept);
  RUN_TEST(test_a_path_outside_the_root_is_refused);
  RUN_TEST(test_boot_state_tells_power_on_from_restart_and_why_the_last_run_ended);
  RUN_TEST(test_mac_text_in_either_spelling);
  RUN_TEST(test_the_interface_mac_skips_an_all_zero_one);
  RUN_TEST(test_urls_are_devnets_shape);
  RUN_TEST(test_the_reader_keeps_a_whole_body_fed_any_way);
  RUN_TEST(test_empty_not_half_too_big_or_cut_short);
  RUN_TEST(test_a_post_carries_the_key_and_the_body_and_reads_a_2xx);
  RUN_TEST(test_a_refusal_body_is_read_only_when_asked);
  RUN_TEST(test_an_answer_too_big_for_the_buffer_is_empty_not_half);
  RUN_TEST(test_a_server_that_never_answers_is_no_answer_inside_the_budget);
  RUN_TEST(test_nobody_listening_is_no_answer);
  RUN_TEST(test_the_scanner_reads_a_line_from_a_real_tty_and_rebauds);
  return UNITY_END();
}
