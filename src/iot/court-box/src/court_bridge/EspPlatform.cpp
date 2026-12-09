// The ESP8266's side of BridgePlatform.h: the board calls main.cpp used to make
// inline, moved here unchanged so the same main.cpp also builds for the Pi.
//
// Every function below is a line or a block that was in main.cpp before the seam;
// the comments that explained them came with them.

#ifdef TARGET_COURT_BRIDGE

#include <Arduino.h>
#include <ESP8266HTTPClient.h>
#include <ESP8266WiFi.h>

#include <stddef.h>
#include <stdint.h>
#include <string.h>

#include "BridgePlatform.h"
#include "EspLifeline.h"
#include "arduino_hal/ArduinoClock.h"
#include "arduino_hal/LittleFsStore.h"
#include "arduino_hal/SerialTransport.h"
#include "devapi/DeviceClient.h"

namespace {

arduino_hal::ArduinoClock gClock;
arduino_hal::SerialTransport gMega(Serial);
arduino_hal::LittleFsStore gStore;
arduino_hal::LittleFsFiles gFiles;
arduino_hal::RtcEpoch gEpoch;

/// Reads from `stream` into `out` until `want` bytes, the server closes, or
/// the call's whole budget runs out (BR-11). Returns the bytes read.
size_t readUpTo(WiFiClient* stream, char* out, size_t want, const bridgelogic::CallBudget& budget) {
  size_t got = 0U;
  while (stream != nullptr && got < want && !budget.expired(gClock.nowMs())) {
    const int avail = stream->available();
    if (avail <= 0) {
      if (!stream->connected()) {
        break;
      }
      delay(1);
      continue;
    }
    const size_t room = want - got;
    const int n = stream->read(reinterpret_cast<uint8_t*>(out) + got,
                               static_cast<size_t>(avail) < room ? static_cast<size_t>(avail) : room);
    if (n > 0) {
      got += static_cast<size_t>(n);
    }
  }
  return got;
}

/// The body's length in `out`, or 0 — EMPTY, NOT HALF — when its declared
/// length is at or past the buffer, it was cut short, or an undeclared body
/// is longer than the buffer.
size_t readBody(WiFiClient* stream, int declared, char* out, size_t outCap,
                const bridgelogic::CallBudget& budget) {
  if (declared >= 0 && static_cast<size_t>(declared) >= outCap) {
    return 0U;
  }
  const size_t want = declared < 0 ? outCap - 1U : static_cast<size_t>(declared);
  const size_t got = readUpTo(stream, out, want, budget);
  if (declared >= 0 && got != static_cast<size_t>(declared)) {
    return 0U; // cut short: nothing, never half
  }
  if (declared < 0 && stream != nullptr && stream->available() > 0) {
    return 0U; // undeclared and longer than the buffer
  }
  return got;
}

} // namespace

namespace bridgeplat {

hal::IClock& clock() {
  return gClock;
}

hal::ITransport& megaLink() {
  return gMega;
}

void beginMegaLink(size_t rxRingBytes) {
  gMega.begin(rxRingBytes);
}

hal::IStore& store() {
  return gStore;
}

bridgelogic::IFiles& files() {
  return gFiles;
}

bool beginStorage() {
  const bool mounted = gStore.begin();
  arduino_hal::LittleFsFiles::prepare();
  return mounted;
}

void startNetwork(const char* ssid, const char* password) {
  // persistent(false) keeps the core from writing a second, invisible copy of
  // the credential in its own flash record. DHCP: no WiFi.config(), no static
  // address — see main.cpp's header.
  WiFi.persistent(false);
  WiFi.mode(WIFI_STA);
  WiFi.begin(ssid, password);
}

void joinNetwork(const char* ssid, const char* password) {
  WiFi.disconnect();
  WiFi.begin(ssid, password);
}

bool networkUp() {
  return WiFi.status() == WL_CONNECTED;
}

void macAddress(uint8_t mac[6]) {
  WiFi.macAddress(mac);
}

/// One POST inside `budget` (BR-11): the client's per-phase timeout is half of
/// what is left, so the connect and the status line together end by the
/// deadline, and the body read stops at it.
int post(const PostCall& call, const bridgelogic::CallBudget& budget) {
  char* const out = call.out;
  const size_t outCap = call.outCap;
  WiFiClient client;
  HTTPClient http;
  if (!http.begin(client, call.url)) {
    return 0;
  }
  http.useHTTP10(true);
  http.setReuse(false);
  http.setTimeout(budget.phaseTimeoutMs(gClock.nowMs()));
  http.addHeader("Content-Type", "application/json");
  http.addHeader(devapi::kHeaderAuthorization, call.authHeader);
  const int status = http.POST(reinterpret_cast<const uint8_t*>(call.body), strlen(call.body));
  const bool hasOut = status > 0 && out != nullptr && outCap > 0U;
  if (hasOut) {
    out[0] = '\0';
  }
  if (hasOut && (call.readRefusal || (status >= 200 && status < 300))) {
    out[readBody(http.getStreamPtr(), http.getSize(), out, outCap, budget)] = '\0';
  }
  http.end();
  return status;
}

/// HONEST LIMIT: RANDOM_REG32 is fed by RF noise and is only well distributed
/// once the radio is up. Nothing reads it before startNetwork().
uint32_t hardwareRandom() {
  return RANDOM_REG32;
}

bool powerOnReset() {
  const rst_info* reset = ESP.getResetInfoPtr();
  return reset == nullptr || reset->reason == REASON_DEFAULT_RST;
}

/// The ESP8266's own reset reason as the `diag.reset` word (device-api.md §13).
const char* resetWord() {
  const rst_info* info = ESP.getResetInfoPtr();
  switch (info != nullptr ? info->reason : 0U) {
  case REASON_DEFAULT_RST:
    return "power_on";
  case REASON_WDT_RST:
    return "hw_wdt";
  case REASON_EXCEPTION_RST:
    return "exception";
  case REASON_SOFT_WDT_RST:
    return "soft_wdt";
  case REASON_SOFT_RESTART:
    return "software";
  case REASON_DEEP_SLEEP_AWAKE:
    return "deep_sleep";
  case REASON_EXT_SYS_RST:
    return "external";
  default:
    return "unknown";
  }
}

/// The bridge's own health (§13): reset cause, heap, stack and flash.
void fillDiag(devlink::DiagReport& diag) {
  diag.reset = resetWord();
  const rst_info* resetInfo = ESP.getResetInfoPtr();
  if (resetInfo != nullptr && resetInfo->reason == REASON_EXCEPTION_RST) {
    diag.exc = resetInfo->exccause;
    diag.epc1 = resetInfo->epc1;
  }
  diag.heap = ESP.getFreeHeap();
  diag.block = ESP.getMaxFreeBlockSize();
  diag.stackMin = ESP.getFreeContStack();
  diag.sketchFree = ESP.getFreeSketchSpace();
  diag.flashMb = ESP.getFlashChipRealSize() / (1024UL * 1024UL);
}

void restart() {
  ESP.restart();
}

void yieldBriefly() {
  yield();
}

bool epochBegin(bool powerOn, uint32_t nowMs) {
  return gEpoch.begin(powerOn, nowMs);
}

uint64_t epochTick(uint32_t nowMs) {
  return gEpoch.tick(nowMs);
}

uint64_t epochNow(uint32_t nowMs) {
  return gEpoch.now(nowMs);
}

} // namespace bridgeplat

#endif // TARGET_COURT_BRIDGE
