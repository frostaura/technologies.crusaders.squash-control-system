#include "pi_hal/PosixFiles.h"

#include <errno.h>
#include <fcntl.h>
#include <string.h>
#include <sys/stat.h>
#include <unistd.h>

namespace pi_hal {

namespace {

bool makeDir(const char* path) {
  return mkdir(path, 0700) == 0 || errno == EEXIST;
}

/// fsync, then close: the data is on the card before the rename makes it current.
bool syncClose(FILE* f) {
  bool ok = fflush(f) == 0;
  ok = fsync(fileno(f)) == 0 && ok;
  ok = fclose(f) == 0 && ok;
  return ok;
}

} // namespace

PosixFiles::PosixFiles() : root_(), ready_(false), stream_(nullptr), streamPath_(), streamTmp_() {
}

PosixFiles::~PosixFiles() {
  static_cast<void>(end(false));
}

bool PosixFiles::mount(const char* root) {
  ready_ = false;
  const int n = snprintf(root_, sizeof(root_), "%s", root);
  if (n <= 0 || static_cast<size_t>(n) >= sizeof(root_) - 8U) {
    return false;
  }
  char st[kFilesPathMax + 4U];
  snprintf(st, sizeof(st), "%s/st", root_);
  ready_ = makeDir(root_) && makeDir(st);
  return ready_;
}

bool PosixFiles::full(const char* path, char* out, size_t cap, bool tmp) const {
  if (!ready_ || path == nullptr || path[0] != '/' || strstr(path, "..") != nullptr) {
    return false;
  }
  const int n = snprintf(out, cap, "%s%s%s", root_, path, tmp ? ".tmp" : "");
  return n > 0 && static_cast<size_t>(n) < cap;
}

bool PosixFiles::write(const char* path, const bridgelogic::Part* parts, uint8_t count) {
  char target[kFilesPathMax];
  char tmp[kFilesPathMax];
  if (!full(path, target, sizeof(target), false) || !full(path, tmp, sizeof(tmp), true)) {
    return false;
  }
  FILE* f = fopen(tmp, "wb");
  if (f == nullptr) {
    return false;
  }
  bool ok = true;
  for (uint8_t i = 0U; i < count && ok; ++i) {
    if (parts[i].len > 0U && fwrite(parts[i].data, 1U, parts[i].len, f) != parts[i].len) {
      ok = false;
    }
  }
  ok = syncClose(f) && ok;
  if (!ok) {
    static_cast<void>(unlink(tmp));
    return false;
  }
  return rename(tmp, target) == 0;
}

size_t PosixFiles::read(const char* path, uint32_t offset, void* out, size_t cap) {
  char target[kFilesPathMax];
  if (out == nullptr || cap == 0U || !full(path, target, sizeof(target), false)) {
    return 0U;
  }
  FILE* f = fopen(target, "rb");
  if (f == nullptr) {
    return 0U;
  }
  size_t got = 0U;
  if (fseek(f, static_cast<long>(offset), SEEK_SET) == 0) {
    got = fread(out, 1U, cap, f);
  }
  fclose(f);
  return got;
}

uint32_t PosixFiles::size(const char* path) {
  char target[kFilesPathMax];
  struct stat st;
  if (!full(path, target, sizeof(target), false) || stat(target, &st) != 0 || st.st_size < 0) {
    return 0U;
  }
  return static_cast<uint32_t>(st.st_size);
}

void PosixFiles::remove(const char* path) {
  char target[kFilesPathMax];
  if (full(path, target, sizeof(target), false)) {
    static_cast<void>(unlink(target));
  }
}

bool PosixFiles::begin(const char* path) {
  static_cast<void>(end(false));
  if (!full(path, streamPath_, sizeof(streamPath_), false) ||
      !full(path, streamTmp_, sizeof(streamTmp_), true)) {
    return false;
  }
  stream_ = fopen(streamTmp_, "wb");
  return stream_ != nullptr;
}

bool PosixFiles::append(const void* data, size_t len) {
  if (stream_ == nullptr) {
    return false;
  }
  return len == 0U || fwrite(data, 1U, len, stream_) == len;
}

bool PosixFiles::end(bool keep) {
  if (stream_ == nullptr) {
    return false;
  }
  const bool closed = syncClose(stream_);
  stream_ = nullptr;
  if (!keep || !closed) {
    static_cast<void>(unlink(streamTmp_));
    return !keep;
  }
  return rename(streamTmp_, streamPath_) == 0;
}

} // namespace pi_hal
