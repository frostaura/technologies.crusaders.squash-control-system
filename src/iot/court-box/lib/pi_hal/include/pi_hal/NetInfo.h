// The Pi's network facts for the bridge: is there a link, and what is the box's
// MAC. The network itself is the operating system's (Ethernet or WiFi set up in
// Raspberry Pi OS) — the bridge never joins one on the Pi.
//
// The MAC is the box's identity at the API, so it must not change between runs.
// It is read from /sys/class/net (the Pi's own eth0 or wlan0 under host
// networking); an explicit override exists for a deployment that cannot see them.

#ifndef CRUSADERS_PI_HAL_NETINFO_H
#define CRUSADERS_PI_HAL_NETINFO_H

#include <stddef.h>
#include <stdint.h>

namespace pi_hal {

/// "aa:bb:cc:dd:ee:ff" or "aabbccddeeff" (either case) into six bytes.
bool parseMac(const char* text, uint8_t mac[6]);

/// The MAC of the first of eth0, wlan0, end0, then any other non-loopback
/// interface under `sysClassNet`, with a non-zero address. False when none.
bool readInterfaceMac(uint8_t mac[6], const char* sysClassNet = "/sys/class/net");

/// True when some non-loopback interface is up and has an IPv4 or IPv6 address.
bool networkUp();

/// Bytes the kernel reports as MemAvailable, 0 when unknown.
uint64_t memAvailableBytes();

/// Fills `out` with `len` bytes from the kernel's RNG; false on failure.
bool randomBytes(void* out, size_t len);

} // namespace pi_hal

#endif // CRUSADERS_PI_HAL_NETINFO_H
