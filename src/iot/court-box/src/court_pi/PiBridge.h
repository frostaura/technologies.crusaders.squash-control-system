// How src/court_pi/main.cpp hands the bridge its Pi: the runtime configuration
// that replaces secrets.h, and the restart request the bridge raises.

#ifndef CRUSADERS_COURT_PI_PIBRIDGE_H
#define CRUSADERS_COURT_PI_PIBRIDGE_H

#include <stdint.h>

#include "hal/Transport.h"

#include "pi_hal/BoardState.h"

namespace court_pi {

struct BridgeConfig {
  /// devnet's base URL (`http://host[:port]`) and the club's device API key:
  /// the first-boot defaults, as secrets.h's were.
  const char* apiBaseUrl;
  const char* apiKey;
  /// The box's identity at the API.
  uint8_t mac[6];
  /// The records, the key/value store and the board state live under here.
  const char* dataDir;
  /// What the bridge's millisecond clock reads at start (tests start it near
  /// the 49.7-day wrap).
  uint32_t startMs;
};

/// Wires the bridge's ports. Must be called before the bridge's setup().
/// False when the data directory cannot be used.
bool configureBridge(const BridgeConfig& config, hal::ITransport& link, pi_hal::BoardState& board);

/// True once the bridge has asked for a restart (bridgeplat::restart()).
bool restartRequested();

} // namespace court_pi

#endif // CRUSADERS_COURT_PI_PIBRIDGE_H
