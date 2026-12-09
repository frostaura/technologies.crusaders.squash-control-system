// The Raspberry Pi 5 court box's wiring — the one place it is written down in code.
//
// Transcribed from the bench wiring sheet ("RASPBERRY PI 5 | COURT BOX WIRING",
// BCM GPIO numbers and physical header pins) and the annotated 40-pin header
// photo that came with it. The hardware is built to this; firmware adapts to
// the hardware, never the reverse. tests/test_pi_hal pins every row below
// against the sheet, so an edit here without an edit there is a red suite.
//
//   COURT LIGHT SSR OUTPUTS (SSR-40 DA, 3.3 V triggered; SSR input - to GND, pin 9)
//     Court A  GPIO17  pin 11      Court C  GPIO22  pin 15
//     Court B  GPIO27  pin 13      Court D  GPIO23  pin 16
//   EIGHT PUSH BUTTONS (other contact of every button to GND; internal pull-ups)
//     Court A  GPIO5   pin 29      15 min   GPIO26  pin 37
//     Court B  GPIO6   pin 31      30 min   GPIO16  pin 36
//     Court C  GPIO13  pin 33      45 min   GPIO20  pin 38
//     Court D  GPIO19  pin 35      60 min   GPIO21  pin 40
//   GM65 QR SCANNER (UART0, /dev/ttyAMA0; the Pi never writes to the scanner)
//     Scanner TX -> GPIO15 / pin 10 (Pi RX). Scanner RX is not connected.
//     Scanner 5 V from the fused 5 V rail; GND common.
//   20x4 LCD (PCF8574 backpack, 5 V) THROUGH A CJMCU-9306 / PCA9306 LEVEL SHIFTER
//     SDA1 -> GPIO2 / pin 3, SCL1 -> GPIO3 / pin 5 (i2c-1, /dev/i2c-1);
//     converter 3.3 V side from pin 1, 5 V side from the LCD's 5 V rail.
//
// Pins 9, 14, 20, 25, 30, 34 and 39 are grounds; the sheet uses 9 for the SSR
// minus and the scanner. Nothing here drives GPIO 0-3 or 14: those belong to
// the HAT EEPROM, I2C and the UART.

#ifndef CRUSADERS_PI_HAL_PINMAP_H
#define CRUSADERS_PI_HAL_PINMAP_H

#include <stdint.h>

#include "hal/Button.h"
#include "hal/Relay.h"

namespace pi_hal {

/// One wire: the BCM GPIO number (the line offset on the Pi 5's RP1 gpiochip)
/// and the physical header pin, which is what a person with a screwdriver reads.
struct Wire {
  uint8_t bcm;
  uint8_t pin;
};

/// Relay channel i is court A + i (hal::IRelayPort's order).
inline constexpr Wire kRelayWires[hal::kRelayChannelCount] = {{17U, 11U}, {27U, 13U}, {22U, 15U}, {23U, 16U}};

/// Button channel i is hal::IButtonPort's order: the four court keys A-D, then
/// the four duration keys 15, 30, 45 and 60 minutes.
inline constexpr Wire kButtonWires[hal::kButtonCount] = {{5U, 29U},  {6U, 31U},  {13U, 33U}, {19U, 35U},
                                                         {26U, 37U}, {16U, 36U}, {20U, 38U}, {21U, 40U}};

/// The scanner's UART and the LCD's bus, as the Pi 5 names them once
/// `dtparam=uart0=on` and `dtparam=i2c_arm=on` are in config.txt.
inline constexpr char kScannerDevice[] = "/dev/ttyAMA0";
inline constexpr char kLcdBusDevice[] = "/dev/i2c-1";

/// The GM65's factory rate. The relay half auto-detects another (`SBAUD`), as
/// the Mega did.
inline constexpr uint32_t kScannerBaud = 9600UL;

/// The label the Pi 5's header gpiochip reports (RP1). Its number moved from 4
/// to 0 in the 6.6 kernels, so the chip is found by label, never by number.
inline constexpr char kGpioChipLabel[] = "pinctrl-rp1";

/// The highest BCM number on the 40-pin header.
inline constexpr uint8_t kMaxHeaderBcm = 27U;

} // namespace pi_hal

#endif // CRUSADERS_PI_HAL_PINMAP_H
