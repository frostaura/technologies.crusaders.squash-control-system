// bridgelogic::IFiles over a directory: the bridge's records (the last accepted
// answer, carried events, the key ring, the network set) on the Pi's SD card,
// where the ESP kept them in LittleFS.
//
// Atomic as the interface demands: a write goes to `<path>.tmp`, is fsync'd and
// renamed over the old file, so a power cut leaves the previous file or the new
// one. Paths are the bridge's own ("/st/...") under the root given to mount().

#ifndef CRUSADERS_PI_HAL_POSIXFILES_H
#define CRUSADERS_PI_HAL_POSIXFILES_H

#include <stddef.h>
#include <stdint.h>
#include <stdio.h>

#include "bridgelogic/Records.h"

namespace pi_hal {

inline constexpr size_t kFilesPathMax = 256U;

class PosixFiles final : public bridgelogic::IFiles {
public:
  PosixFiles();
  ~PosixFiles() override;
  PosixFiles(const PosixFiles&) = delete;
  PosixFiles& operator=(const PosixFiles&) = delete;

  /// Uses `root` (created if missing) and its `st/` subdirectory.
  bool mount(const char* root);

  bool write(const char* path, const bridgelogic::Part* parts, uint8_t count) override;
  size_t read(const char* path, uint32_t offset, void* out, size_t cap) override;
  uint32_t size(const char* path) override;
  void remove(const char* path) override;
  bool begin(const char* path) override;
  bool append(const void* data, size_t len) override;
  bool end(bool keep) override;

private:
  bool full(const char* path, char* out, size_t cap, bool tmp) const;

  char root_[kFilesPathMax];
  bool ready_;
  FILE* stream_;
  char streamPath_[kFilesPathMax];
  char streamTmp_[kFilesPathMax];
};

} // namespace pi_hal

#endif // CRUSADERS_PI_HAL_POSIXFILES_H
