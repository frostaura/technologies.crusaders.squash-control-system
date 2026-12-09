// The bridge's platform seam: everything main.cpp needs from the board it runs on.
//
// WHY THIS EXISTS
// ---------------
// The bridge — the half of the court box that talks to the API — runs on two
// boards: the ESP8266 beside the Mega (court_bridge), and the Raspberry Pi 5 that
// replaces both chips (court_pi). main.cpp is the SAME file on both: every scan,
// heartbeat, roster, reconcile and event-drain decision it makes is compiled once
// per target from one source, so the Pi cannot drift from the firmware the host
// suites and the soak have been pinning for a year.
//
// What differs is only what a board IS: its clock, its link to the relay half, its
// flash, its radio, its HTTP client, its reset reason and its RNG. Those are the
// functions below. The ESP8266's are in EspPlatform.cpp beside this file (the
// calls that used to be inline in main.cpp, moved verbatim); the Pi's are in
// src/court_pi/PiBridgePlatform.cpp.
//
// Nothing here is a new behaviour. A function that has no meaning on one board
// (the WiFi association on a Pi whose network is the OS's) says so in its own
// implementation, never by an #ifdef in main.cpp.

#ifndef CRUSADERS_COURT_BRIDGE_BRIDGEPLATFORM_H
#define CRUSADERS_COURT_BRIDGE_BRIDGEPLATFORM_H

#include <stddef.h>
#include <stdint.h>

#include "hal/Clock.h"
#include "hal/Store.h"
#include "hal/Transport.h"

#include "bridgelogic/CallBudget.h"
#include "bridgelogic/Records.h"
#include "devlink/Cadence.h"

namespace bridgeplat {

// --- the ports -----------------------------------------------------------------

/// The bridge's millisecond clock (wraps at 2^32, like millis()).
hal::IClock& clock();

/// The link to the relay half: the ESP's UART0 to the Mega, or the Pi's in-process
/// pipe to its relay thread. Opened by beginMegaLink().
hal::ITransport& megaLink();

/// Opens the relay-half link with a receive ring of at least `rxRingBytes`.
void beginMegaLink(size_t rxRingBytes);

/// The key/value store the event queue's sequence mark lives in.
hal::IStore& store();

/// The record files the lifeline persists (the last answer, carried events, keys,
/// the network set).
bridgelogic::IFiles& files();

/// Mounts the store and prepares the record directories. False when the store is
/// unusable; the bridge runs on regardless (it did on the ESP too).
bool beginStorage();

// --- first-boot defaults ---------------------------------------------------------

/// The four values the box starts from until the server's `key_next` and `net`
/// replace them. Compiled in from secrets.h on the ESP; read from the environment
/// on the Pi. Never empty on either.
const char* firstBootSsid();
const char* firstBootPassword();
const char* firstBootBaseUrl();
const char* firstBootApiKey();

// --- the network -------------------------------------------------------------------

/// Brings the network up at boot with the first profile.
void startNetwork(const char* ssid, const char* password);

/// Leaves whatever network is joined and joins this one (a new `net` profile, or
/// the supervisor's next profile).
void joinNetwork(const char* ssid, const char* password);

/// True while the box has a link it can send a request over.
bool networkUp();

/// The box's identity: six bytes of MAC.
void macAddress(uint8_t mac[6]);

/// One POST: where, with which key, what, and where the answer goes.
struct PostCall {
  const char* url;
  /// The whole `Authorization` header value (`Bearer <key>`).
  const char* authHeader;
  const char* body;
  char* out;
  size_t outCap;
  /// Keep the body of a refusal (non-2xx) as well.
  bool readRefusal;
};

/// One POST of `call.body` to `call.url`, inside `budget`. Returns the HTTP
/// status, or 0 for no answer. The body of a 2xx — and of any status when
/// `readRefusal` — is copied into `out` NUL-terminated, EMPTY rather than half
/// when it is cut short or does not fit (`out[0]` is '\0' then).
int post(const PostCall& call, const bridgelogic::CallBudget& budget);

// --- the board itself ------------------------------------------------------------

/// A 32-bit draw from the hardware RNG (only after startNetwork() on the ESP).
uint32_t hardwareRandom();

/// True when this boot began from power-on rather than a reset that kept RAM-backed
/// state (the epoch below).
bool powerOnReset();

/// The board's reset reason as the heartbeat's `diag.reset` word.
const char* resetWord();

/// The board's own health for `diag` (heap, stack, flash; the exception address
/// after a crash). `heapMin` is main.cpp's to keep.
void fillDiag(devlink::DiagReport& diag);

/// Restarts the bridge. Called only when the bridge is idle (main.cpp's rule).
void restart();

/// Lets the board's background work run during a busy wait (the ESP's yield()).
void yieldBriefly();

// --- the warm epoch ------------------------------------------------------------------

/// A millisecond count that survives a warm reset (ESP RTC memory; a Pi reboot-scoped
/// file) and restarts at a power-on. `epochBegin` answers whether it was carried.
bool epochBegin(bool powerOn, uint32_t nowMs);
uint64_t epochTick(uint32_t nowMs);
uint64_t epochNow(uint32_t nowMs);

} // namespace bridgeplat

#endif // CRUSADERS_COURT_BRIDGE_BRIDGEPLATFORM_H
