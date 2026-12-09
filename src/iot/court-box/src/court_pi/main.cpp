// Crusaders court box on a Raspberry Pi 5 — the composition root.
//
// WHAT THIS IS
// ------------
// The court box used to be two chips: a Mega 2560 (relays, buttons, LCD, scanner
// and an INDEPENDENT auto-off timer) and an ESP8266 (the API, the roster, the
// event queue — every decision about members), joined by a 9600 baud UART. The
// Pi 5 replaces both, and this process is both:
//
//   * THE RELAY HALF — courtlogic::CourtBox, the SAME code the Mega 3.0.0 runs,
//     on its own thread, over pi_hal's GPIO relays and buttons, the I2C LCD and
//     the UART scanner. It owns the relay deadline and the authorisation cap,
//     so the lights still go off on time if the bridge thread hangs, the network
//     drops and the backend dies.
//   * THE BRIDGE — src/court_bridge/main.cpp, the SAME file the ESP8266 runs,
//     on a second thread, through src/court_bridge/BridgePlatform.h's seam
//     (PiBridgePlatform.cpp here).
//   * THE WIRE between them — pi_hal::LinkPipe, carrying the unchanged serial
//     protocol (docs/specs/device-serial-protocol.md v3): checksummed frames,
//     acknowledgements, `!LIVE`, `!WANT`. Neither half knows it is not a UART.
//
// Nothing a member, an admin or the API sees is different: the same requests,
// the same screens, the same timeouts, the same restore after a power cut.
//
// WHAT STANDS BEHIND THE LIGHTS
// -----------------------------
//   1. The relay half's own auto-off timer and authorisation cap (as on the Mega).
//   2. The kernel watchdog (--watchdog), kicked by the relay thread once per pass
//      and nowhere else: a relay half that stops passing reboots the Pi.
//   3. A supervisor here: a relay thread that stops passing, or a bridge thread
//      stuck for longer than any call it can make, ends the process — lights
//      OFF first — for Docker or systemd to start again.
//   4. Every stop switches every relay OFF and hands each line back with its
//      pull-down, and every start claims them already OFF (pi_hal::PiRelay).
//
// --virtual runs the same two halves with console hardware instead of the Pi's
// pins — relays and the LCD printed, `scan <code>` / `btn <key>` on stdin — so
// the whole box runs against a real API on any Linux or Mac. That is what
// test/e2e-device/pi_box.py drives.

#include <signal.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

#include <atomic>
#include <thread>

#include "PiBridge.h"
#include "courtlogic/CourtBox.h"
#include "devapi/DeviceClient.h"
#include "devnet/Net.h"
#include "fwversion/Version.h"
#include "pi_hal/BoardState.h"
#include "pi_hal/LinkPipe.h"
#include "pi_hal/LinuxGpio.h"
#include "pi_hal/LinuxI2c.h"
#include "pi_hal/NetInfo.h"
#include "pi_hal/PiButtons.h"
#include "pi_hal/PiLcd.h"
#include "pi_hal/PiRelay.h"
#include "pi_hal/PinMap.h"
#include "pi_hal/UartScanner.h"
#include "pi_hal/Watchdog.h"
#include "posix_hal/ConsoleButtons.h"
#include "posix_hal/ConsoleDisplay.h"
#include "posix_hal/ConsoleRelay.h"
#include "posix_hal/ConsoleScanner.h"
#include "posix_hal/PosixClock.h"
#include "posix_hal/StdinLines.h"
#include "protocol/Protocol.h"

#ifndef RELAY_ACTIVE_LOW
#error "RELAY_ACTIVE_LOW is not defined — court_pi takes the relays' boot polarity from platformio.ini"
#endif

// The bridge's entry points (src/court_bridge/main.cpp).
void setup();
void loop();

namespace {

constexpr char kDefaultDataDir[] = "/var/lib/crusaders-court";
constexpr char kWatchdogDefault[] = "/dev/watchdog";
constexpr uint32_t kWatchdogSeconds = 10U;

/// Longer than any single bridge pass can legitimately take: one HTTP call is
/// bounded by bridgelogic::kCallBudgetMs (seconds), a flash write by the card.
constexpr uint32_t kBridgeStallMs = 120000UL;
/// The relay half passes every millisecond or so; a second of silence is a fault.
constexpr uint32_t kRelayStallMs = 5000UL;

/// How long a stop waits for the bridge to finish its pass (an HTTP call).
constexpr uint32_t kBridgeJoinMs = 8000UL;

constexpr int kExitConfig = 2;
constexpr int kExitHardware = 3;
constexpr int kExitStall = 70;
constexpr int kExitRestart = 75;

volatile sig_atomic_t gSignal = 0;

void onSignal(int sig) {
  gSignal = sig;
}

struct Options {
  bool virtualHardware = false;
  const char* dataDir = kDefaultDataDir;
  const char* apiBaseUrl = nullptr;
  const char* apiKey = nullptr;
  const char* apiKeyFile = nullptr;
  const char* mac = nullptr;
  const char* gpioChip = nullptr;
  const char* i2cBus = pi_hal::kLcdBusDevice;
  const char* scanner = pi_hal::kScannerDevice;
  const char* watchdog = nullptr;
  const char* startMs = nullptr;
};

/// One `--flag VALUE` option and the COURT_* variable that sets it too.
struct ValueOption {
  const char* flag;
  const char* env;
  const char* Options::*field;
};

constexpr ValueOption kValueOptions[] = {
    {"--api", "COURT_API_BASE_URL", &Options::apiBaseUrl},
    {"--key", "COURT_DEVICE_API_KEY", &Options::apiKey},
    {"--key-file", "COURT_DEVICE_API_KEY_FILE", &Options::apiKeyFile},
    {"--data", "COURT_DATA_DIR", &Options::dataDir},
    {"--mac", "COURT_DEVICE_MAC", &Options::mac},
    {"--gpiochip", "COURT_GPIOCHIP", &Options::gpioChip},
    {"--i2c", "COURT_LCD_I2C", &Options::i2cBus},
    {"--scanner", "COURT_SCANNER_TTY", &Options::scanner},
    {"--watchdog", "COURT_WATCHDOG", &Options::watchdog},
    {"--start-ms", "COURT_START_MS", &Options::startMs},
};

bool envFlag(const char* name) {
  const char* v = getenv(name);
  return v != nullptr && (strcmp(v, "1") == 0 || strcmp(v, "true") == 0 || strcmp(v, "yes") == 0);
}

void usage() {
  printf("usage: court_pi [options]   (every option also reads the COURT_* variable named)\n"
         "  --api URL          COURT_API_BASE_URL     the API, http://host[:port] (required)\n"
         "  --key KEY          COURT_DEVICE_API_KEY   the club's device API key (required,\n"
         "  --key-file PATH    COURT_DEVICE_API_KEY_FILE  or read from a file / Docker secret)\n"
         "  --data DIR         COURT_DATA_DIR         records and state (default %s)\n"
         "  --mac MAC          COURT_DEVICE_MAC       the box's identity (default: eth0/wlan0)\n"
         "  --gpiochip PATH    COURT_GPIOCHIP         default: the chip labelled %s\n"
         "  --i2c PATH         COURT_LCD_I2C          default %s\n"
         "  --scanner PATH     COURT_SCANNER_TTY      default %s\n"
         "  --watchdog PATH    COURT_WATCHDOG         arm the kernel watchdog (e.g. %s; 0 = off)\n"
         "  --virtual          COURT_VIRTUAL=1        console hardware: no pins touched\n"
         "  --start-ms MS      COURT_START_MS         both clocks start here (4294963200: wrap in 4 s)\n"
         "  COURT_TRACE_LINK=1 prints every frame between the relay half and the bridge\n"
         "virtual console: 'scan <code>', 'btn <A-D|1-4>', 'quit'\n",
         kDefaultDataDir, pi_hal::kGpioChipLabel, pi_hal::kLcdBusDevice, pi_hal::kScannerDevice,
         kWatchdogDefault);
}

/// The environment first, then the command line over it.
bool parseOptions(int argc, char** argv, Options& o) {
  o.virtualHardware = envFlag("COURT_VIRTUAL");
  for (const ValueOption& opt : kValueOptions) {
    const char* v = getenv(opt.env);
    if (v != nullptr && v[0] != '\0') {
      o.*opt.field = v;
    }
  }
  for (int i = 1; i < argc; ++i) {
    if (strcmp(argv[i], "--virtual") == 0) {
      o.virtualHardware = true;
      continue;
    }
    const ValueOption* match = nullptr;
    for (const ValueOption& opt : kValueOptions) {
      match = strcmp(argv[i], opt.flag) == 0 ? &opt : match;
    }
    if (match == nullptr || i + 1 >= argc) {
      return false;
    }
    o.*match->field = argv[++i];
  }
  // "0"/"off" means no watchdog; "1" the default device.
  if (o.watchdog != nullptr && (strcmp(o.watchdog, "0") == 0 || strcmp(o.watchdog, "off") == 0)) {
    o.watchdog = nullptr;
  } else if (o.watchdog != nullptr && strcmp(o.watchdog, "1") == 0) {
    o.watchdog = kWatchdogDefault;
  }
  return true;
}

/// The key from --key, or the first line of --key-file. Static storage: the
/// bridge keeps the pointer for the life of the process.
const char* loadKey(const Options& o) {
  static char key[devapi::kMaxApiKeyLen + 2U];
  if (o.apiKeyFile == nullptr) {
    return o.apiKey;
  }
  FILE* f = fopen(o.apiKeyFile, "r");
  if (f == nullptr) {
    return nullptr;
  }
  const bool read = fgets(key, sizeof(key), f) != nullptr;
  fclose(f);
  if (!read) {
    return nullptr;
  }
  key[strcspn(key, "\r\n")] = '\0';
  return key;
}

/// What secrets.h was on the ESP, checked as the ESP's build checked it.
/// kExitConfig with the reason printed, or 0.
int configure(const Options& o, court_pi::BridgeConfig& config) {
  const char* key = loadKey(o);
  if (o.apiBaseUrl == nullptr || key == nullptr || key[0] == '\0') {
    fprintf(stderr, "[pi] COURT_API_BASE_URL and COURT_DEVICE_API_KEY (or _FILE) are required\n");
    usage();
    return kExitConfig;
  }
  if (devnet::checkBaseUrl(o.apiBaseUrl) != devnet::Refusal::Ok) {
    fprintf(stderr, "[pi] COURT_API_BASE_URL must be http://host[:port] with no path or trailing slash: %s\n",
            o.apiBaseUrl);
    return kExitConfig;
  }
  if (strlen(key) > devapi::kMaxApiKeyLen) {
    fprintf(stderr, "[pi] the device API key is longer than %u characters\n",
            static_cast<unsigned>(devapi::kMaxApiKeyLen));
    return kExitConfig;
  }
  config.apiBaseUrl = o.apiBaseUrl;
  config.apiKey = key;
  config.dataDir = o.dataDir;
  config.startMs = o.startMs != nullptr ? static_cast<uint32_t>(strtoul(o.startMs, nullptr, 10)) : 0U;
  const bool macOk =
      o.mac != nullptr ? pi_hal::parseMac(o.mac, config.mac) : pi_hal::readInterfaceMac(config.mac);
  if (!macOk) {
    fprintf(stderr, "[pi] no MAC address: pass --mac / COURT_DEVICE_MAC (the box's identity at the API)\n");
    return kExitConfig;
  }
  return 0;
}

void sleepMs(uint32_t ms) {
  timespec ts;
  ts.tv_sec = static_cast<time_t>(ms / 1000U);
  ts.tv_nsec = static_cast<long>(ms % 1000U) * 1000000L;
  static_cast<void>(nanosleep(&ts, nullptr));
}

void logRelay(uint8_t channel, bool on, bool high, void* context) {
  static_cast<void>(context);
  printf("[relay] court %c %s (pin level %s)\n", static_cast<char>('A' + channel), on ? "ON " : "OFF",
         high ? "HIGH" : "LOW");
  static_cast<void>(fflush(stdout));
}

void sampleButtonsWhilePainting(void* context) {
  static_cast<courtlogic::CourtBox*>(context)->sampleButtons();
}

/// Every port the relay half can be given: the Pi's, and the console's for
/// --virtual. None of the constructors touches hardware.
struct Ports {
  explicit Ports(hal::RelayPolarity polarity, hal::IClock& clock)
      : piRelay(gpio, polarity), piButtons(gpio), piLcd(i2c, micros), consoleRelay(polarity),
        consoleButtons(clock) {}

  pi_hal::LinuxGpio gpio;
  pi_hal::PiRelay piRelay;
  pi_hal::PiButtons piButtons;
  pi_hal::LinuxI2c i2c;
  pi_hal::MonotonicMicros micros;
  pi_hal::PiLcd piLcd;
  pi_hal::UartScanner piScanner;
  pi_hal::Watchdog watchdog;

  posix_hal::ConsoleRelay consoleRelay;
  posix_hal::ConsoleDisplay consoleDisplay;
  posix_hal::ConsoleScanner consoleScanner;
  posix_hal::ConsoleButtons consoleButtons;
  posix_hal::StdinLines console;
};

/// The GPIO chip: as configured, or the one labelled as the Pi 5's header.
const char* findChip(const Options& o, char* buf, size_t cap) {
  if (o.gpioChip != nullptr) {
    return o.gpioChip;
  }
  if (pi_hal::LinuxGpio::findChipByLabel(pi_hal::kGpioChipLabel, buf, cap)) {
    return buf;
  }
  fprintf(stderr, "[pi] no gpiochip labelled %s — is this a Pi 5, and is /dev/gpiochip* passed through?\n",
          pi_hal::kGpioChipLabel);
  return nullptr;
}

/// The Pi's pins. Relays FIRST, claimed already OFF, before anything else can
/// take time. kExitHardware when the relays or buttons cannot be held; the LCD,
/// the scanner and the watchdog only warn — a box with no glass still lights.
int startPiHardware(const Options& o, Ports& p) {
  char buf[64] = {};
  const char* chip = findChip(o, buf, sizeof(buf));
  if (chip == nullptr) {
    return kExitHardware;
  }
  if (!p.gpio.open(chip) || !p.piRelay.begin()) {
    fprintf(stderr,
            "[pi] cannot claim the relay lines on %s — refusing to run a box that cannot hold a court "
            "dark\n",
            chip);
    return kExitHardware;
  }
  p.piRelay.setObserver(logRelay, nullptr);
  if (!p.piButtons.begin()) {
    fprintf(stderr, "[pi] cannot claim the button lines on %s\n", chip);
    p.piRelay.shutdown();
    return kExitHardware;
  }
  printf("[pi] relays on GPIO 17/27/22/23 and buttons on GPIO 5/6/13/19/26/16/20/21 via %s\n", chip);
  if (!p.i2c.open(o.i2cBus)) {
    fprintf(stderr, "[pi] cannot open %s — the LCD stays dark (dtparam=i2c_arm=on?)\n", o.i2cBus);
  }
  if (!p.piScanner.open(o.scanner, pi_hal::kScannerBaud)) {
    fprintf(stderr, "[pi] cannot open %s — no scans until it can (dtparam=uart0=on?)\n", o.scanner);
  }
  if (o.watchdog != nullptr && p.watchdog.open(o.watchdog, kWatchdogSeconds)) {
    printf("[pi] watchdog %s armed at %u s\n", o.watchdog, static_cast<unsigned>(kWatchdogSeconds));
  } else if (o.watchdog != nullptr) {
    fprintf(stderr, "[pi] cannot open the watchdog %s — running without it\n", o.watchdog);
  }
  return 0;
}

/// The LCD after `!BOOT`, as on the Mega (FWM-01): its probe and init take time.
void startLcd(const Options& o, Ports& p, courtlogic::CourtBox& box) {
  p.piLcd.setIdleHook(sampleButtonsWhilePainting, &box);
  p.piLcd.begin();
  if (p.piLcd.found()) {
    printf("[pi] LCD answered at 0x%02x\n", p.piLcd.address());
  } else {
    fprintf(stderr, "[pi] no LCD answered on %s (probed 0x27, 0x3F, 0x20-0x26, 0x38-0x3E)\n", o.i2cBus);
  }
}

/// The console's vocabulary in --virtual, as the simulator's.
void handleCommand(const char* line, Ports& p) {
  if (strcmp(line, "quit") == 0) {
    gSignal = SIGTERM;
    return;
  }
  if (strncmp(line, "scan ", 5U) == 0) {
    p.consoleScanner.feedLine(line + 5);
    return;
  }
  proto::Key key = proto::Key::CourtA;
  if (strncmp(line, "btn ", 4U) == 0 && proto::keyFromChar(line[4], key)) {
    p.consoleButtons.press(static_cast<uint8_t>(key));
    return;
  }
  printf("[pi] not a command: %s (scan <code>, btn <A-D|1-4>, quit)\n", line);
}

/// What the threads share with the supervisor.
struct Run {
  std::atomic<bool> stop{false};
  std::atomic<uint32_t> relayPasses{0U};
  std::atomic<uint32_t> bridgePasses{0U};
  std::atomic<bool> bridgeDone{false};
  std::thread relayThread;
  std::thread bridgeThread;
};

/// The relay half: one pass a millisecond, the watchdog kicked here and nowhere
/// else, and dark on the way out whatever the reason.
void relayHalf(bool virtualHardware, Ports& p, courtlogic::CourtBox& box, Run& run) {
  while (!run.stop.load()) {
    p.watchdog.kick();
    box.poll();
    while (virtualHardware && p.console.poll()) {
      handleCommand(p.console.line(), p);
    }
    run.relayPasses.fetch_add(1U);
    sleepMs(1U);
  }
  if (virtualHardware) {
    p.consoleRelay.allOff();
  } else {
    p.piRelay.shutdown();
  }
}

/// The bridge: src/court_bridge/main.cpp's setup() and loop(), as on the ESP.
void bridgeHalf(Run& run) {
  setup();
  while (!run.stop.load() && !court_pi::restartRequested()) {
    loop();
    run.bridgePasses.fetch_add(1U);
    sleepMs(1U);
  }
  run.bridgeDone.store(true);
}

/// Watches both halves until a signal, a restart request or a stall. Returns
/// the exit code and sets the word the next start reads.
int supervise(Run& run, pi_hal::ExitWord& word) {
  constexpr uint32_t kTickMs = 100U;
  uint32_t lastRelay = 0U;
  uint32_t lastBridge = 0U;
  uint32_t relayQuietMs = 0U;
  uint32_t bridgeQuietMs = 0U;
  word = pi_hal::ExitWord::External;
  while (gSignal == 0) {
    sleepMs(kTickMs);
    if (court_pi::restartRequested()) {
      word = pi_hal::ExitWord::Software;
      return kExitRestart;
    }
    const uint32_t r = run.relayPasses.load();
    const uint32_t b = run.bridgePasses.load();
    relayQuietMs = r == lastRelay ? relayQuietMs + kTickMs : 0U;
    bridgeQuietMs = b == lastBridge ? bridgeQuietMs + kTickMs : 0U;
    lastRelay = r;
    lastBridge = b;
    if (relayQuietMs >= kRelayStallMs || bridgeQuietMs >= kBridgeStallMs) {
      fprintf(stderr, "[pi] the %s thread stopped passing — stopping the box for its supervisor\n",
              relayQuietMs >= kRelayStallMs ? "relay" : "bridge");
      word = pi_hal::ExitWord::None; // reads as `exception` next start
      return kExitStall;
    }
  }
  return 0;
}

/// The relay half's ports: the console's in --virtual, the Pi's otherwise.
courtlogic::CourtPorts portsFor(bool virtualHw, Ports& p, hal::ITransport& link, hal::IClock& clock) {
  if (virtualHw) {
    return courtlogic::CourtPorts{p.consoleRelay, p.consoleDisplay, p.consoleScanner, p.consoleButtons, link,
                                  clock};
  }
  return courtlogic::CourtPorts{p.piRelay, p.piLcd, p.piScanner, p.piButtons, link, clock};
}

/// Stops both halves — the relays OFF and released first — records why, and
/// leaves. Does not return.
[[noreturn]] void finish(Run& run, Ports& p, pi_hal::BoardState& board, pi_hal::ExitWord word, int exitCode) {
  run.stop.store(true);
  run.relayThread.join(); // the relays are OFF and released once this returns
  for (uint32_t waited = 0U; !run.bridgeDone.load() && waited < kBridgeJoinMs; waited += 10U) {
    sleepMs(10U);
  }
  p.watchdog.disarm();
  board.recordExit(word);
  printf("[pi] stopped (%s)\n", exitCode == kExitRestart ? "restart" : (exitCode == 0 ? "signal" : "fault"));
  static_cast<void>(fflush(stdout));
  if (run.bridgeDone.load()) {
    run.bridgeThread.join();
    exit(exitCode);
  }
  // The bridge is mid-call past its own budget: leave without it. Its records are
  // written at the top of each pass, so nothing accepted is lost.
  run.bridgeThread.detach();
  _Exit(exitCode);
}

} // namespace

int main(int argc, char** argv) {
  Options options;
  if (!parseOptions(argc, argv, options)) {
    usage();
    return kExitConfig;
  }
  setvbuf(stdout, nullptr, _IOLBF, 0);
  static_cast<void>(signal(SIGPIPE, SIG_IGN));
  static_cast<void>(signal(SIGINT, onSignal));
  static_cast<void>(signal(SIGTERM, onSignal));

  court_pi::BridgeConfig bridgeConfig{};
  const int configured = configure(options, bridgeConfig);
  if (configured != 0) {
    return configured;
  }
  pi_hal::BoardState board;
  if (!board.begin(options.dataDir)) {
    fprintf(stderr, "[pi] cannot write to the data directory %s\n", options.dataDir);
    return kExitConfig;
  }
  printf("[pi] Crusaders court box %s on a Raspberry Pi — %s hardware, last stop: %s\n", fw::kFirmwareVersion,
         options.virtualHardware ? "VIRTUAL" : "real", board.resetWord());
  const uint8_t* m = bridgeConfig.mac;
  printf("[pi] API %s, MAC %02x%02x%02x%02x%02x%02x, data %s\n", options.apiBaseUrl, m[0], m[1], m[2], m[3],
         m[4], m[5], options.dataDir);

  posix_hal::PosixClock relayClock(bridgeConfig.startMs);
  pi_hal::LinkPipe link;
  link.setTrace(envFlag("COURT_TRACE_LINK"));
  Ports ports(hal::relayPolarityFor(RELAY_ACTIVE_LOW != 0), relayClock);
  const bool virtualHw = options.virtualHardware;
  if (virtualHw) {
    static_cast<void>(ports.console.begin());
  } else {
    const int started = startPiHardware(options, ports);
    if (started != 0) {
      return started;
    }
  }
  // LegacyDialect::Refuse, as on the production Mega.
  courtlogic::CourtBox box(portsFor(virtualHw, ports, link.relayEnd(), relayClock),
                           proto::LegacyDialect::Refuse);
  // `!BOOT` and `!STATE` before the LCD, as on the Mega. 0x01 is the AVR's
  // power-on flag, 0x02 its external reset: a process restart.
  box.boot(board.powerOn() ? 0x01U : 0x02U);
  ports.watchdog.kick();
  if (!virtualHw) {
    startLcd(options, ports, box);
  }
  ports.watchdog.kick();
  static_cast<void>(court_pi::configureBridge(bridgeConfig, link.bridgeEnd(), board));

  Run run;
  run.relayThread = std::thread([&]() { relayHalf(virtualHw, ports, box, run); });
  run.bridgeThread = std::thread([&]() { bridgeHalf(run); });
  pi_hal::ExitWord word = pi_hal::ExitWord::External;
  const int exitCode = supervise(run, word);

  finish(run, ports, board, word, exitCode);
}
