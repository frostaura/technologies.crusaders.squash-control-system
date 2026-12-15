// See include/bridgelogic/RemoteOff.h and docs/specs/device-api.md §15.2, §11.2.

#include "bridgelogic/RemoteOff.h"

#include <string.h>

#include "devapi/Json.h"
#include "devlink/RosterSync.h"

namespace bridgelogic {

namespace {

namespace json = devapi::json;

bool isLowerHex(char c) {
  return (c >= '0' && c <= '9') || (c >= 'a' && c <= 'f');
}

/// Exactly eight lowercase hex digits.
bool isHex8(const char* s, size_t n) {
  if (n != 8U) {
    return false;
  }
  for (size_t i = 0U; i < 8U; ++i) {
    if (!isLowerHex(s[i])) {
      return false;
    }
  }
  return true;
}

uint32_t hex8Value(const char* s) {
  uint32_t v = 0U;
  for (size_t i = 0U; i < 8U; ++i) {
    const char c = s[i];
    v = (v << 4U) | static_cast<uint32_t>(c <= '9' ? c - '0' : c - 'a' + 10);
  }
  return v;
}

/// `<cmd>|<relay>|<ref>`, read by its first three fields; any after them are
/// a later server's and ignored (§11.2.5).
bool parseCommand(const char* s, size_t n, OffCommand& out) {
  size_t start[3] = {0U, 0U, 0U};
  size_t len[3] = {0U, 0U, 0U};
  uint8_t fields = 0U;
  size_t from = 0U;
  for (size_t i = 0U; i <= n && fields < 3U; ++i) {
    if (i == n || s[i] == '|') {
      start[fields] = from;
      len[fields] = i - from;
      ++fields;
      from = i + 1U;
    }
  }
  if (fields < 3U || !isHex8(s + start[0], len[0]) || len[1] != 1U || s[start[1]] < '0' ||
      s[start[1]] >= static_cast<char>('0' + kSnapshotRelays)) {
    return false;
  }
  const char* ref = s + start[2];
  const bool none = len[2] == 1U && ref[0] == '-';
  if (!none && !isHex8(ref, len[2])) {
    return false;
  }
  out.id = hex8Value(s + start[0]);
  out.relay = static_cast<uint8_t>(s[start[1]] - '0');
  memset(out.ref, 0, sizeof(out.ref));
  if (!none) {
    memcpy(out.ref, ref, 8U);
  }
  return true;
}

} // namespace

RemoteOff::RemoteOff()
    : count_(0U), litRef_(), ringIds_(), ringResults_(), ringNext_(0U), ringCount_(0U), done_(),
      doneCount_(0U) {
}

ReadResult RemoteOff::read(const char* body, size_t len) {
  count_ = 0U;
  size_t at = json::findTopLevelArray(body, len, "lights_off");
  if (at == json::kNotFound) {
    return json::findTopLevelKey(body, len, "lights_off") == json::kNotFound ? ReadResult::Absent
                                                                             : ReadResult::Unreadable;
  }
  size_t start = 0U;
  size_t n = 0U;
  bool isString = false;
  bool bad = false;
  while (devlink::detail::nextArrayElement(body, len, at, start, n, isString)) {
    if (count_ >= kMaxCommands || !isString || !parseCommand(body + start, n, commands_[count_])) {
      bad = true;
      continue;
    }
    ++count_;
  }
  return bad ? ReadResult::Unreadable : ReadResult::Adopted;
}

devlink::OffResult RemoteOff::decide(const OffCommand& c, bool lit) const {
  if (!lit) {
    return devlink::OffResult::Dark;
  }
  const char* mine = litRef(c.relay);
  if (c.ref[0] == '\0' || (mine[0] != '\0' && strcmp(c.ref, mine) == 0)) {
    return devlink::OffResult::Off;
  }
  return devlink::OffResult::Stale;
}

void RemoteOff::observe(const Snapshot& snap, uint8_t heldMask) {
  for (uint8_t i = 0U; i < snap.count; ++i) {
    const SnapshotCourt& c = snap.courts[i];
    if (c.lit && c.ref[0] != '\0' && (heldMask & static_cast<uint8_t>(1U << c.relay)) != 0U) {
      lit(c.relay, c.ref);
    }
  }
}

void RemoteOff::lit(uint8_t relay, const char* ref) {
  if (relay < kSnapshotRelays) {
    strncpy(litRef_[relay], ref, sizeof(litRef_[relay]) - 1U);
    litRef_[relay][8] = '\0';
  }
}

void RemoteOff::released(uint8_t relay) {
  if (relay < kSnapshotRelays) {
    litRef_[relay][0] = '\0';
  }
}

const char* RemoteOff::litRef(uint8_t relay) const {
  return relay < kSnapshotRelays ? litRef_[relay] : "";
}

bool RemoteOff::handledBefore(uint32_t id, devlink::OffResult& result) const {
  for (uint8_t i = 0U; i < ringCount_; ++i) {
    if (ringIds_[i] == id) {
      result = ringResults_[i];
      return true;
    }
  }
  return false;
}

void RemoteOff::handled(uint32_t id, devlink::OffResult result) {
  devlink::OffResult known = result;
  if (!handledBefore(id, known)) {
    remember(id, result);
  }
  for (uint8_t i = 0U; i < doneCount_; ++i) {
    if (done_[i].cmd == id) {
      return;
    }
  }
  if (doneCount_ < devlink::kMaxLightsOffElements) {
    done_[doneCount_].cmd = id;
    done_[doneCount_].result = result;
    ++doneCount_;
  }
  // Never full in practice: an accepted beat spends the acknowledgements
  // (heard) before its answer's commands — at most four — are handled. Were it
  // full, the command left out is re-sent by the server and acknowledged from
  // the ring then.
}

void RemoteOff::remember(uint32_t id, devlink::OffResult result) {
  ringIds_[ringNext_] = id;
  ringResults_[ringNext_] = result;
  ringNext_ = static_cast<uint8_t>((ringNext_ + 1U) % kRemembered);
  if (ringCount_ < kRemembered) {
    ++ringCount_;
  }
}

} // namespace bridgelogic
