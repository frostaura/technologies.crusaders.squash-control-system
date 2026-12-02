// The bridge's HTTP client on the Pi: one POST over a plain socket, HTTP/1.0,
// `Connection: close`, inside the caller's whole-call budget — the same request
// the ESP8266's HTTPClient sent with useHTTP10(true) and setReuse(false).
//
// The base URL is devnet's (`http://` + host[:port], no path, never https), so
// this is a small client on purpose: no TLS, no redirects, no keep-alive, no
// chunked bodies (an HTTP/1.0 request is never answered chunked).
//
// THE BODY RULE IS THE SEAM'S: EMPTY, NOT HALF. A body whose Content-Length is
// at or past the buffer is refused before a byte of it is kept; one cut short
// reads empty; an undeclared one longer than the buffer reads empty.
//
// The response reader is a pure state machine (HttpResponseReader) so the host
// suite drives it byte by byte; the socket half is exercised against a real
// listener in the same suite.

#ifndef CRUSADERS_PI_HAL_HTTPPOST_H
#define CRUSADERS_PI_HAL_HTTPPOST_H

#include <stddef.h>
#include <stdint.h>

#include "hal/Clock.h"

namespace pi_hal {

inline constexpr size_t kHttpHostMax = 96U;
inline constexpr size_t kHttpHeaderMax = 2048U;

/// `http://host[:port][/path]` split; false for anything else.
struct HttpUrl {
  char host[kHttpHostMax];
  uint16_t port;
  const char* path; // into the parsed string; "/" when absent
};

bool parseHttpUrl(const char* url, HttpUrl& out);

/// Reads a response: status line, headers, body. Feed it bytes; it says when
/// it has seen the end of the headers and then copies the body into `out`.
class HttpResponseReader {
public:
  HttpResponseReader(char* out, size_t outCap, bool keepBody);

  /// Consumes `len` bytes. False once the response is malformed.
  bool feed(const uint8_t* data, size_t len);

  /// The peer closed the connection: finishes the body.
  void finish();

  bool headersDone() const { return headersDone_; }

  int status() const { return status_; }

  /// -1 when the response declared none.
  long contentLength() const { return contentLength_; }

  /// True once a declared body is complete (more reading is pointless).
  bool complete() const;
  /// The body length in `out`, 0 when it broke the rule above.
  size_t bodyLength() const;

private:
  bool parseHeaders();
  bool feedHeaderByte(uint8_t byte);
  void feedBodyByte(uint8_t byte);

  char header_[kHttpHeaderMax];
  size_t headerLen_;
  char* out_;
  size_t outCap_;
  bool keepBody_;
  bool headersDone_;
  bool malformed_;
  bool overflow_;
  bool finished_;
  int status_;
  long contentLength_;
  size_t bodyLen_;
};

/// One POST: the request and where its answer goes.
struct HttpRequest {
  const char* url;
  /// The whole `Authorization` header value (`Bearer <key>`).
  const char* authorization;
  /// JSON.
  const char* body;
  char* out;
  size_t outCap;
  /// Keep the body of a non-2xx answer as well.
  bool readRefusal;
};

struct HttpResult {
  /// The HTTP status, or 0 when there was no answer inside the budget.
  int status;
  size_t bodyLength;
};

/// POSTs `req.body` (JSON) to `req.url` with `Authorization: <req.authorization>`.
/// The whole call — resolve, connect, send, read — ends by `deadlineMs` on
/// `clock`. The body of a 2xx, or of any status when `readRefusal`, lands
/// NUL-terminated in `out`; otherwise `out` is left empty.
HttpResult httpPost(const HttpRequest& req, hal::IClock& clock, uint32_t deadlineMs);

} // namespace pi_hal

#endif // CRUSADERS_PI_HAL_HTTPPOST_H
