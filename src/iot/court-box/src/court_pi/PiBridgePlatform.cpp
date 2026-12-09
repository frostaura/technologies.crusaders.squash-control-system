// The Raspberry Pi 5's side of src/court_bridge/BridgePlatform.h: the bridge's
// ports on Linux. See BridgePlatform.h for what each one is; this file says only
// what is different on a Pi.
//
//   * The link to the relay half is the in-process LinkPipe, not a UART.
//   * The network is the operating system's. There is no WiFi to join: the
//     server's `net` still moves the API base URL (devnet adopts it exactly as on
//     the ESP), and its WiFi profiles are accepted and ignored.
//   * The first-boot defaults come from the environment (src/court_pi/main.cpp),
//     not from a compiled secrets.h.
//   * A restart is the process exiting for its supervisor (Docker's restart
//     policy, or systemd) to start again; main.cpp switches the lights off on the
//     way out and the warm restore re-lights what the server says is live.

#include <stdint.h>
#include <stdio.h>
#include <string.h>
#include <sys/statvfs.h>
#include <time.h>

#include <atomic>

#include "../court_bridge/BridgePlatform.h"
#include "PiBridge.h"
#include "pi_hal/BoardState.h"
#include "pi_hal/HttpPost.h"
#include "pi_hal/NetInfo.h"
#include "pi_hal/PosixFiles.h"
#include "posix_hal/FileStore.h"
#include "posix_hal/PosixClock.h"

namespace {

/// Placeholders for the network profile the bridge's network set insists on:
/// on a Pi it names the OS's network and nothing joins it.
constexpr char kOsNetwork[] = "os-managed";
constexpr char kOsPassword[] = "os-managed";

/// The bridge binds its clock and its link by reference during static
/// initialisation (`hal::IClock& gClock = bridgeplat::clock();`), long before
/// main() has read the configuration that builds them. So what it binds to are
/// these two forwarders, which exist from the start and reach the real objects
/// once configureBridge() has made them.
class ConfiguredClock final : public hal::IClock {
public:
  uint32_t nowMs() override { return inner != nullptr ? inner->nowMs() : 0U; }

  posix_hal::PosixClock* inner = nullptr;
};

class ConfiguredLink final : public hal::ITransport {
public:
  bool connected() override { return inner != nullptr && inner->connected(); }

  size_t writable() override { return inner != nullptr ? inner->writable() : 0U; }

  size_t write(const uint8_t* data, size_t len) override {
    return inner != nullptr ? inner->write(data, len) : 0U;
  }

  bool read(uint8_t& out) override { return inner != nullptr && inner->read(out); }

  uint16_t rxOverruns() const override { return inner != nullptr ? inner->rxOverruns() : 0U; }

  hal::ITransport* inner = nullptr;
};

ConfiguredClock gClock;
ConfiguredLink gLink;
posix_hal::FileStore gStore;
pi_hal::PosixFiles gFiles;
pi_hal::BoardState* gBoard = nullptr;
court_pi::BridgeConfig gConfig = {};
char gDataDir[200] = {};
char gApiBase[128] = {};
char gApiKey[160] = {};
bool gApiIsLocal = false;
std::atomic<bool> gRestart(false);

bool hostIsLoopback(const char* baseUrl) {
  pi_hal::HttpUrl url;
  if (!pi_hal::parseHttpUrl(baseUrl, url)) {
    return false;
  }
  return strcmp(url.host, "localhost") == 0 || strncmp(url.host, "127.", 4U) == 0;
}

} // namespace

namespace court_pi {

bool configureBridge(const BridgeConfig& config, hal::ITransport& link, pi_hal::BoardState& board) {
  gConfig = config;
  snprintf(gDataDir, sizeof(gDataDir), "%s", config.dataDir);
  snprintf(gApiBase, sizeof(gApiBase), "%s", config.apiBaseUrl);
  snprintf(gApiKey, sizeof(gApiKey), "%s", config.apiKey);
  gApiIsLocal = hostIsLoopback(gApiBase);
  // Built on the first (and only) call, with the configured start: the clock
  // lives as long as the process.
  static posix_hal::PosixClock clock(config.startMs);
  gClock.inner = &clock;
  gLink.inner = &link;
  gBoard = &board;
  return true;
}

bool restartRequested() {
  return gRestart.load();
}

} // namespace court_pi

namespace bridgeplat {

hal::IClock& clock() {
  return gClock;
}

hal::ITransport& megaLink() {
  return gLink;
}

void beginMegaLink(size_t rxRingBytes) {
  // The pipe's rings are pi_hal::kLinkRingBytes each — the ESP's 4096-byte ring.
  static_cast<void>(rxRingBytes);
}

hal::IStore& store() {
  return gStore;
}

bridgelogic::IFiles& files() {
  return gFiles;
}

bool beginStorage() {
  char kv[256];
  snprintf(kv, sizeof(kv), "%s/kv", gDataDir);
  const bool store = gStore.begin(kv);
  const bool files = gFiles.mount(gDataDir);
  if (!store || !files) {
    fprintf(stderr, "[bridge] cannot use the data directory %s\n", gDataDir);
  }
  return store && files;
}

const char* firstBootSsid() {
  return kOsNetwork;
}

const char* firstBootPassword() {
  return kOsPassword;
}

const char* firstBootBaseUrl() {
  return gApiBase;
}

const char* firstBootApiKey() {
  return gApiKey;
}

void startNetwork(const char* ssid, const char* password) {
  static_cast<void>(ssid);
  static_cast<void>(password);
}

void joinNetwork(const char* ssid, const char* password) {
  static_cast<void>(password);
  // The server's `net` named a WiFi: on a Pi that is Raspberry Pi OS's to join,
  // not this process's. Said once per request so the log explains it.
  printf("[bridge] the server asked to join network \"%s\"; the Pi's network is the OS's — ignored\n",
         ssid != nullptr ? ssid : "");
  static_cast<void>(fflush(stdout));
}

bool networkUp() {
  // A backend on this same Pi (the Portainer stack) is reachable whatever the
  // LAN is doing; anything else needs an interface that is up with an address.
  return gApiIsLocal || pi_hal::networkUp();
}

void macAddress(uint8_t mac[6]) {
  memcpy(mac, gConfig.mac, 6U);
}

int post(const PostCall& call, const bridgelogic::CallBudget& budget) {
  const uint32_t now = gClock.nowMs();
  const uint32_t deadline = now + budget.remainingMs(now);
  const pi_hal::HttpRequest req = {call.url, call.authHeader, call.body,
                                   call.out, call.outCap,     call.readRefusal};
  return pi_hal::httpPost(req, gClock, deadline).status;
}

uint32_t hardwareRandom() {
  uint32_t value = 0U;
  if (!pi_hal::randomBytes(&value, sizeof(value))) {
    timespec ts;
    clock_gettime(CLOCK_MONOTONIC, &ts);
    value = static_cast<uint32_t>(ts.tv_nsec) ^ static_cast<uint32_t>(ts.tv_sec);
  }
  return value;
}

bool powerOnReset() {
  return gBoard->powerOn();
}

const char* resetWord() {
  return gBoard->resetWord();
}

void fillDiag(devlink::DiagReport& diag) {
  diag.reset = resetWord();
  const uint64_t avail = pi_hal::memAvailableBytes();
  diag.heap = avail > UINT32_MAX ? UINT32_MAX : static_cast<uint32_t>(avail);
  diag.block = diag.heap;
  struct statvfs fs;
  if (statvfs(gDataDir, &fs) == 0) {
    const uint64_t total = static_cast<uint64_t>(fs.f_blocks) * fs.f_frsize;
    const uint64_t free = static_cast<uint64_t>(fs.f_bavail) * fs.f_frsize;
    diag.flashMb = static_cast<uint32_t>(total / (1024ULL * 1024ULL));
    diag.sketchFree = free > UINT32_MAX ? UINT32_MAX : static_cast<uint32_t>(free);
  }
}

void restart() {
  if (!gRestart.exchange(true)) {
    printf("[bridge] restart requested — the process exits for its supervisor to start again\n");
    static_cast<void>(fflush(stdout));
  }
}

void yieldBriefly() {
  // The relay half drains the link from its own thread; a millisecond lets it.
  timespec ts;
  ts.tv_sec = 0;
  ts.tv_nsec = 1000000L;
  static_cast<void>(nanosleep(&ts, nullptr));
}

bool epochBegin(bool powerOn, uint32_t nowMs) {
  static_cast<void>(nowMs);
  // CLOCK_BOOTTIME ran straight through a process restart; a reboot restarted it.
  return !powerOn;
}

uint64_t epochTick(uint32_t nowMs) {
  static_cast<void>(nowMs);
  return pi_hal::BoardState::bootMs();
}

uint64_t epochNow(uint32_t nowMs) {
  static_cast<void>(nowMs);
  return pi_hal::BoardState::bootMs();
}

} // namespace bridgeplat
