#include "pi_hal/BoardState.h"

#include <errno.h>
#include <stdio.h>
#include <string.h>
#include <sys/stat.h>
#include <time.h>
#include <unistd.h>

namespace pi_hal {

namespace {

bool readLine(const char* path, char* out, size_t cap) {
  FILE* f = fopen(path, "r");
  if (f == nullptr) {
    return false;
  }
  const bool ok = fgets(out, static_cast<int>(cap), f) != nullptr;
  fclose(f);
  if (!ok) {
    return false;
  }
  out[strcspn(out, "\r\n")] = '\0';
  return out[0] != '\0';
}

} // namespace

uint64_t BoardState::bootMs() {
  timespec ts;
#ifdef CLOCK_BOOTTIME
  clock_gettime(CLOCK_BOOTTIME, &ts);
#else
  clock_gettime(CLOCK_MONOTONIC, &ts);
#endif
  return static_cast<uint64_t>(ts.tv_sec) * 1000ULL + static_cast<uint64_t>(ts.tv_nsec) / 1000000ULL;
}

bool BoardState::begin(const char* dir, const char* bootIdPath) {
  // The first thing to touch the data directory, so it makes it: a fresh
  // `--data` path on a Pi with no Docker volume behind it is the normal case.
  if (mkdir(dir, 0700) != 0 && errno != EEXIST) {
    return false;
  }
  snprintf(path_, sizeof(path_), "%s/boardstate", dir);
  if (!readLine(bootIdPath, bootId_, sizeof(bootId_))) {
    // No boot id (not Linux): every start is a power-on, which is the safe
    // reading — a cold restore trusts less than a warm one.
    snprintf(bootId_, sizeof(bootId_), "unknown");
  }
  char last[128] = {};
  powerOn_ = true;
  resetWord_ = "power_on";
  if (readLine(path_, last, sizeof(last)) && strcmp(bootId_, "unknown") != 0) {
    // "<boot id> <word>"
    const size_t idLen = strlen(bootId_);
    if (strncmp(last, bootId_, idLen) == 0 && (last[idLen] == ' ' || last[idLen] == '\0')) {
      powerOn_ = false;
      const char* word = last[idLen] == ' ' ? last + idLen + 1 : "";
      if (strcmp(word, "software") == 0) {
        resetWord_ = "software";
      } else if (strcmp(word, "external") == 0) {
        resetWord_ = "external";
      } else {
        resetWord_ = "exception";
      }
    }
  }
  return write(ExitWord::None);
}

bool BoardState::write(ExitWord word) {
  char tmp[sizeof(path_) + 8U];
  snprintf(tmp, sizeof(tmp), "%s.tmp", path_);
  FILE* f = fopen(tmp, "w");
  if (f == nullptr) {
    return false;
  }
  const char* text =
      word == ExitWord::Software ? " software" : (word == ExitWord::External ? " external" : "");
  fprintf(f, "%s%s\n", bootId_, text);
  bool ok = fflush(f) == 0;
  ok = fsync(fileno(f)) == 0 && ok;
  ok = fclose(f) == 0 && ok;
  return ok && rename(tmp, path_) == 0;
}

void BoardState::recordExit(ExitWord word) {
  static_cast<void>(write(word));
}

} // namespace pi_hal
