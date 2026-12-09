---
name: technologies-crusaders-squash-control-system-decisions-court-pi
description: "The court box moved to a Raspberry Pi 5 (court_pi 4.0.0, 2026-12-02): the Mega's relay half and the ESP's bridge as two threads of one process over an in-process link, pi_hal drivers to the bench sheet, a Docker stack of its own; bridge 3.1.1's owed !WANT."
type: decision
last_verified: 2026-12-02
---

# Decisions — the court box on a Raspberry Pi 5

Branch `claude/kind-meitner-2z2dwb`, 2026-12-02, on the founder's instruction to migrate the court box to a Pi 5
wired per the bench sheet ("RASPBERRY PI 5 | COURT BOX WIRING") and to run the web stack on the same Pi under
Portainer. Firmware versions themselves live in [`decisions-court-box.md`](decisions-court-box.md).

- **Both halves, one process, two threads, the protocol unchanged.** `lib/courtlogic`'s `CourtBox` (the Mega 3.0.0's
  code) on a relay thread; `src/court_bridge/main.cpp` (the ESP's file, unforked) on a bridge thread; between them
  `pi_hal::LinkPipe`, two mutex-guarded 4 KB rings carrying the v3 serial protocol. *Why:* a rewrite would have
  thrown away a year of pinned behaviour; the thread split keeps the relay half's auto-off timer, cap and
  bridge-liveness verdict independent of a bridge stuck in an HTTP call — the reason the Mega existed.
- **The board seam is `src/court_bridge/BridgePlatform.h`.** Every ESP call `main.cpp` made (WiFi, HTTPClient,
  LittleFS, RTC memory, reset info, RANDOM_REG32, yield) moved verbatim to `EspPlatform.cpp`; the Pi's side is
  `src/court_pi/PiBridgePlatform.cpp`. The secrets block stays in `main.cpp` under `#ifndef TARGET_COURT_PI` so the
  Arduino export's secrets rewrites still apply. The bridge binds `gClock`/`gMega` during static init, so the Pi's
  clock and link are static forwarders filled in by `configureBridge()` (a null reference crashed the first run).
- **Safety on the Pi:** relay lines claimed already OFF and *driven* LOW when off (never floating — unlike the Mega's
  released-as-input); every stop drives all OFF and releases each line pulled down; `gpio=17,27,22,23=op,dl` in
  `config.txt` holds them LOW through boot; the relay thread alone kicks `/dev/watchdog` (10 s); a supervisor exits
  the process if either thread stops passing (relay 5 s, bridge 120 s) for Docker to restart it.
- **Runtime config replaces `secrets.h`** (`COURT_API_BASE_URL`, `COURT_DEVICE_API_KEY[_FILE]`); `net`'s WiFi
  profiles are ignored (the OS owns the network) but its base URL is honoured. Identity is the Pi's eth0/wlan0 MAC,
  hence `network_mode: host`. Warm/cold from the kernel boot id; the epoch is `CLOCK_BOOTTIME`; `diag.reset` is
  `power_on` / `software` / `external` / `exception` from a `boardstate` file. The server still records the box's
  `hardware` as `Esp8266` (it is inferred at registration; no backend change was made).
- **Deployment:** `docker-compose.court-pi.yml` is a separate Portainer stack built from the repo on the Pi
  (`court-box/Dockerfile.pi`, context `src/iot`, a new `src/iot/.dockerignore` keeping `secrets.h`, `.venv` and `.pio`
  out of every image). Separate so a web redeploy never darkens a court. Four devices, `cap_drop: ALL`, no
  `privileged`. CI builds `court_pi` but does **not** publish a court-box image (deliberately: the three-image
  publish/promote rules were left alone).
- **Bridge 3.1.1 (found by the Pi e2e, PI-6):** on a relay-half boot `onMegaBoot` queues eight `!CFG` before the
  restore `!WANT`; MegaTx has eight acknowledged-command slots, so the `!WANT` was refused and the reconciler's
  60 s pace delayed the re-light past a minute. Now `gWantOwed` re-sends it when a slot frees. The ESP needs a cable
  flash to get it; its stack budget is unchanged (2,720 B worst path).
- **Proof:** `test_pi_hal` (36 cases, host and arm64-under-qemu), `test/e2e-device/pi_box.py` (37 assertions against
  the real API and Postgres, passed on x86 and on the arm64 binary under qemu), `make test-pi-arm64` in CI's iot-build
  job, `CourtPiStackTests` in `test/infra`. Not proven: the RP1 GPIO/i2c ioctls on real silicon — the bench check.
