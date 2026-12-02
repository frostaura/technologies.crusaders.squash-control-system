#include "pi_hal/HttpPost.h"

#include <errno.h>
#include <fcntl.h>
#include <netdb.h>
#include <poll.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <strings.h>
#include <sys/socket.h>
#include <sys/types.h>
#include <unistd.h>

#include "timebase/TimeBase.h"

namespace pi_hal {

namespace {

/// `:NNNNN` up to the path or the end: 1-65535, digits only. Returns where it
/// stopped, or nullptr when it is not a port.
const char* parsePort(const char* digits, uint16_t& port) {
  unsigned long value = 0UL;
  const char* p = digits;
  while (*p >= '0' && *p <= '9' && value <= 65535UL) {
    value = value * 10UL + static_cast<unsigned long>(*p - '0');
    ++p;
  }
  if (p == digits || value == 0UL || value > 65535UL || (*p != '\0' && *p != '/')) {
    return nullptr;
  }
  port = static_cast<uint16_t>(value);
  return p;
}

} // namespace

bool parseHttpUrl(const char* url, HttpUrl& out) {
  static constexpr char kScheme[] = "http://";
  if (url == nullptr || strncmp(url, kScheme, sizeof(kScheme) - 1U) != 0) {
    return false;
  }
  const char* host = url + sizeof(kScheme) - 1U;
  const char* end = host + strcspn(host, ":/");
  const size_t hostLen = static_cast<size_t>(end - host);
  if (hostLen == 0U || hostLen >= sizeof(out.host)) {
    return false;
  }
  memcpy(out.host, host, hostLen);
  out.host[hostLen] = '\0';
  out.port = 80U;
  if (*end == ':') {
    end = parsePort(end + 1, out.port);
    if (end == nullptr) {
      return false;
    }
  }
  out.path = *end == '/' ? end : "/";
  return true;
}

HttpResponseReader::HttpResponseReader(char* out, size_t outCap, bool keepBody)
    : header_(), headerLen_(0U), out_(out), outCap_(outCap), keepBody_(keepBody), headersDone_(false),
      malformed_(false), overflow_(false), finished_(false), status_(0), contentLength_(-1), bodyLen_(0U) {
  if (out_ != nullptr && outCap_ > 0U) {
    out_[0] = '\0';
  }
}

bool HttpResponseReader::parseHeaders() {
  // Status line: "HTTP/1.x NNN ..."
  if (strncmp(header_, "HTTP/1.", 7U) != 0 || headerLen_ < 12U || header_[8] != ' ') {
    return false;
  }
  int status = 0;
  for (size_t i = 9U; i < 12U; ++i) {
    if (header_[i] < '0' || header_[i] > '9') {
      return false;
    }
    status = status * 10 + (header_[i] - '0');
  }
  status_ = status;
  // Headers: one per line; only Content-Length matters here.
  const char* line = strstr(header_, "\r\n");
  while (line != nullptr) {
    line += 2;
    if (strncasecmp(line, "content-length:", 15U) == 0) {
      const char* v = line + 15;
      while (*v == ' ' || *v == '\t') {
        ++v;
      }
      char* endp = nullptr;
      const long n = strtol(v, &endp, 10);
      if (endp == v || n < 0) {
        return false;
      }
      contentLength_ = n;
    }
    line = strstr(line, "\r\n");
  }
  return true;
}

bool HttpResponseReader::feedHeaderByte(uint8_t byte) {
  if (headerLen_ + 1U >= sizeof(header_)) {
    malformed_ = true;
    return false;
  }
  header_[headerLen_++] = static_cast<char>(byte);
  header_[headerLen_] = '\0';
  if (headerLen_ < 4U || memcmp(header_ + headerLen_ - 4U, "\r\n\r\n", 4U) != 0) {
    return true;
  }
  headersDone_ = true;
  if (!parseHeaders()) {
    malformed_ = true;
    return false;
  }
  if (keepBody_ && contentLength_ >= 0 && static_cast<size_t>(contentLength_) >= outCap_) {
    overflow_ = true; // refused before a byte is kept: EMPTY, NOT HALF
  }
  return true;
}

void HttpResponseReader::feedBodyByte(uint8_t byte) {
  if (contentLength_ >= 0 && bodyLen_ >= static_cast<size_t>(contentLength_)) {
    return; // past the declared body: ignored
  }
  if (keepBody_ && !overflow_) {
    if (bodyLen_ + 1U >= outCap_) {
      overflow_ = true;
    } else {
      out_[bodyLen_] = static_cast<char>(byte);
    }
  }
  ++bodyLen_;
}

bool HttpResponseReader::feed(const uint8_t* data, size_t len) {
  for (size_t i = 0U; i < len; ++i) {
    if (malformed_) {
      return false;
    }
    if (!headersDone_) {
      if (!feedHeaderByte(data[i])) {
        return false;
      }
      continue;
    }
    feedBodyByte(data[i]);
  }
  return !malformed_;
}

void HttpResponseReader::finish() {
  finished_ = true;
}

bool HttpResponseReader::complete() const {
  return headersDone_ && contentLength_ >= 0 && bodyLen_ >= static_cast<size_t>(contentLength_);
}

size_t HttpResponseReader::bodyLength() const {
  if (!keepBody_ || !headersDone_ || malformed_ || overflow_) {
    return 0U;
  }
  if (contentLength_ >= 0 && bodyLen_ != static_cast<size_t>(contentLength_)) {
    return 0U; // cut short: nothing, never half
  }
  return bodyLen_;
}

namespace {

#ifdef MSG_NOSIGNAL
constexpr int kSendFlags = MSG_NOSIGNAL;
#else
constexpr int kSendFlags = 0; // the composition root ignores SIGPIPE
#endif

uint32_t remaining(hal::IClock& clock, uint32_t deadlineMs) {
  const uint32_t now = clock.nowMs();
  return tb::reached(now, deadlineMs) ? 0U : deadlineMs - now;
}

int pollFor(int fd, short events, hal::IClock& clock, uint32_t deadlineMs) {
  const uint32_t left = remaining(clock, deadlineMs);
  if (left == 0U) {
    return 0;
  }
  pollfd p;
  p.fd = fd;
  p.events = events;
  p.revents = 0;
  const int r = poll(&p, 1U, static_cast<int>(left > 60000U ? 60000U : left));
  if (r <= 0) {
    return r;
  }
  return (p.revents & (events | POLLHUP | POLLERR)) != 0 ? 1 : 0;
}

int connectWithin(const HttpUrl& url, hal::IClock& clock, uint32_t deadlineMs) {
  addrinfo hints;
  memset(&hints, 0, sizeof(hints));
  hints.ai_family = AF_UNSPEC;
  hints.ai_socktype = SOCK_STREAM;
  char port[8];
  snprintf(port, sizeof(port), "%u", static_cast<unsigned>(url.port));
  addrinfo* found = nullptr;
  if (getaddrinfo(url.host, port, &hints, &found) != 0 || found == nullptr) {
    return -1;
  }
  int fd = -1;
  for (addrinfo* ai = found; ai != nullptr && fd < 0; ai = ai->ai_next) {
    fd = socket(ai->ai_family, ai->ai_socktype, ai->ai_protocol);
    if (fd < 0) {
      continue;
    }
    // Non-blocking and close-on-exec by fcntl rather than socket() flags, which
    // a Mac's socket() does not take (the host suite runs there too).
    const int flags = fcntl(fd, F_GETFL, 0);
    if (flags < 0 || fcntl(fd, F_SETFL, flags | O_NONBLOCK) != 0 || fcntl(fd, F_SETFD, FD_CLOEXEC) != 0) {
      close(fd);
      fd = -1;
      continue;
    }
    if (connect(fd, ai->ai_addr, ai->ai_addrlen) == 0) {
      break;
    }
    if (errno == EINPROGRESS && pollFor(fd, POLLOUT, clock, deadlineMs) == 1) {
      int err = 0;
      socklen_t errLen = sizeof(err);
      if (getsockopt(fd, SOL_SOCKET, SO_ERROR, &err, &errLen) == 0 && err == 0) {
        break;
      }
    }
    close(fd);
    fd = -1;
  }
  freeaddrinfo(found);
  return fd;
}

bool sendAll(int fd, const char* data, size_t len, hal::IClock& clock, uint32_t deadlineMs) {
  size_t sent = 0U;
  while (sent < len) {
    const ssize_t n = send(fd, data + sent, len - sent, kSendFlags);
    if (n > 0) {
      sent += static_cast<size_t>(n);
      continue;
    }
    if (n < 0 && (errno == EAGAIN || errno == EWOULDBLOCK) && pollFor(fd, POLLOUT, clock, deadlineMs) == 1) {
      continue;
    }
    return false;
  }
  return true;
}

} // namespace

namespace {

/// The request line, the headers and the body, inside the budget.
bool sendRequest(int fd, const HttpUrl& url, const HttpRequest& req, hal::IClock& clock,
                 uint32_t deadlineMs) {
  const size_t bodyLen = strlen(req.body);
  char head[512];
  const int headLen = snprintf(head, sizeof(head),
                               "POST %s HTTP/1.0\r\nHost: %s:%u\r\nUser-Agent: crusaders-court-pi\r\n"
                               "Content-Type: application/json\r\nAuthorization: %s\r\n"
                               "Content-Length: %zu\r\nConnection: close\r\n\r\n",
                               url.path, url.host, static_cast<unsigned>(url.port),
                               req.authorization != nullptr ? req.authorization : "", bodyLen);
  return headLen > 0 && static_cast<size_t>(headLen) < sizeof(head) &&
         sendAll(fd, head, static_cast<size_t>(headLen), clock, deadlineMs) &&
         sendAll(fd, req.body, bodyLen, clock, deadlineMs);
}

/// Feeds the answer to `reader` until it is complete, the server closes, or the
/// budget runs out. True when the server closed the connection.
bool receive(int fd, HttpResponseReader& reader, hal::IClock& clock, uint32_t deadlineMs) {
  uint8_t buf[1024];
  while (!reader.complete()) {
    const ssize_t n = recv(fd, buf, sizeof(buf), 0);
    if (n > 0) {
      if (!reader.feed(buf, static_cast<size_t>(n))) {
        return false;
      }
      continue;
    }
    if (n == 0) {
      return true;
    }
    const bool wait = errno == EAGAIN || errno == EWOULDBLOCK;
    if (!wait || pollFor(fd, POLLIN, clock, deadlineMs) != 1) {
      return false; // the budget ran out, or the socket failed
    }
  }
  return false;
}

} // namespace

HttpResult httpPost(const HttpRequest& req, hal::IClock& clock, uint32_t deadlineMs) {
  HttpResult result{0, 0U};
  const bool hasOut = req.out != nullptr && req.outCap > 0U;
  if (hasOut) {
    req.out[0] = '\0';
  }
  HttpUrl parsed;
  if (req.body == nullptr || !parseHttpUrl(req.url, parsed)) {
    return result;
  }
  const int fd = connectWithin(parsed, clock, deadlineMs);
  if (fd < 0) {
    return result;
  }
  if (!sendRequest(fd, parsed, req, clock, deadlineMs)) {
    close(fd);
    return result;
  }
  // The status is only known after the headers, so the reader keeps the body
  // until then and the rule below decides whether it stands.
  HttpResponseReader reader(req.out, req.outCap, hasOut);
  const bool closed = receive(fd, reader, clock, deadlineMs);
  close(fd);
  if (!reader.headersDone()) {
    return result; // no status line inside the budget: no answer
  }
  result.status = reader.status();
  const bool keep = req.readRefusal || (result.status >= 200 && result.status < 300);
  // An undeclared body is only whole when the server closed: otherwise the
  // budget cut it, and a cut body is EMPTY, NOT HALF.
  const bool whole = reader.contentLength() >= 0 || closed;
  result.bodyLength = keep && whole ? reader.bodyLength() : 0U;
  if (hasOut) {
    req.out[result.bodyLength] = '\0';
  }
  return result;
}

} // namespace pi_hal
