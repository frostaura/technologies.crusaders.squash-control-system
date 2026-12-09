#include "pi_hal/NetInfo.h"

#include <dirent.h>
#include <ifaddrs.h>
#include <net/if.h>
#include <netinet/in.h>
#include <stdio.h>
#include <string.h>
#include <sys/socket.h>

namespace pi_hal {

namespace {

int hexValue(char c) {
  if (c >= '0' && c <= '9') {
    return c - '0';
  }
  if (c >= 'a' && c <= 'f') {
    return c - 'a' + 10;
  }
  if (c >= 'A' && c <= 'F') {
    return c - 'A' + 10;
  }
  return -1;
}

bool macOf(const char* sysClassNet, const char* iface, uint8_t mac[6]) {
  char path[256];
  snprintf(path, sizeof(path), "%s/%s/address", sysClassNet, iface);
  FILE* f = fopen(path, "r");
  if (f == nullptr) {
    return false;
  }
  char text[64] = {};
  const bool read = fgets(text, sizeof(text), f) != nullptr;
  fclose(f);
  if (!read) {
    return false;
  }
  text[strcspn(text, "\r\n")] = '\0';
  if (!parseMac(text, mac)) {
    return false;
  }
  uint8_t any = 0U;
  for (uint8_t i = 0U; i < 6U; ++i) {
    any = static_cast<uint8_t>(any | mac[i]);
  }
  return any != 0U;
}

} // namespace

bool parseMac(const char* text, uint8_t mac[6]) {
  if (text == nullptr) {
    return false;
  }
  uint8_t i = 0U;
  const char* p = text;
  while (i < 6U) {
    const int hi = hexValue(p[0]);
    const int lo = hi < 0 ? -1 : hexValue(p[1]);
    if (lo < 0) {
      return false;
    }
    mac[i++] = static_cast<uint8_t>((hi << 4) | lo);
    p += 2;
    if (i < 6U && (*p == ':' || *p == '-')) {
      ++p;
    }
  }
  return *p == '\0';
}

bool readInterfaceMac(uint8_t mac[6], const char* sysClassNet) {
  static const char* const kPreferred[] = {"eth0", "wlan0", "end0"};
  for (const char* iface : kPreferred) {
    if (macOf(sysClassNet, iface, mac)) {
      return true;
    }
  }
  DIR* dir = opendir(sysClassNet);
  if (dir == nullptr) {
    return false;
  }
  bool found = false;
  // Sorted would be nicer; the preferred names above cover a Pi, and any other
  // is an explicit `--mac` away.
  for (dirent* e = readdir(dir); e != nullptr && !found; e = readdir(dir)) {
    if (e->d_name[0] == '.' || strcmp(e->d_name, "lo") == 0) {
      continue;
    }
    found = macOf(sysClassNet, e->d_name, mac);
  }
  closedir(dir);
  return found;
}

bool networkUp() {
  ifaddrs* list = nullptr;
  if (getifaddrs(&list) != 0) {
    return false;
  }
  bool up = false;
  for (ifaddrs* a = list; a != nullptr && !up; a = a->ifa_next) {
    if (a->ifa_addr == nullptr || (a->ifa_flags & IFF_LOOPBACK) != 0U || (a->ifa_flags & IFF_UP) == 0U ||
        (a->ifa_flags & IFF_RUNNING) == 0U) {
      continue;
    }
    up = a->ifa_addr->sa_family == AF_INET || a->ifa_addr->sa_family == AF_INET6;
  }
  freeifaddrs(list);
  return up;
}

uint64_t memAvailableBytes() {
  FILE* f = fopen("/proc/meminfo", "r");
  if (f == nullptr) {
    return 0U;
  }
  char line[128];
  uint64_t kb = 0U;
  while (fgets(line, sizeof(line), f) != nullptr) {
    unsigned long long value = 0ULL;
    if (sscanf(line, "MemAvailable: %llu kB", &value) == 1) {
      kb = static_cast<uint64_t>(value);
      break;
    }
  }
  fclose(f);
  return kb * 1024ULL;
}

bool randomBytes(void* out, size_t len) {
  FILE* f = fopen("/dev/urandom", "rb");
  if (f == nullptr) {
    return false;
  }
  const bool ok = fread(out, 1U, len, f) == len;
  fclose(f);
  return ok;
}

} // namespace pi_hal
