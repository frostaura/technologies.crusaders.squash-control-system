#!/usr/bin/env python3
"""End-to-end proof of the Raspberry Pi 5 court box against the real stack.

`scenario.py` plays the ESP8266 bridge itself and runs only the Mega half as firmware.
On the Pi both halves are ONE binary — `src/iot/court-box/.pio/build/court_pi/program`,
the relay half (`lib/courtlogic`) and the bridge (`src/court_bridge/main.cpp`) on two
threads — so this script plays nothing on the box's side at all. It starts the real
binary with `--virtual` (console relays, LCD, scanner and buttons in place of the Pi's
pins), points it at the real API on a fresh Postgres database, and then does only what
people do: an admin reads the club key, members show QR codes and press buttons, the
server goes down and comes back, the box is stopped and started again.

What is real: the API (from source), Postgres, the whole court-box firmware — every
HTTP request it sends, the serial protocol between its halves, its roster, event queue,
flash records, restore and reconcile. What is played: the four pieces of hardware the
`--virtual` console stands in for, and the members' phones. The Pi's own drivers
(GPIO, I2C, UART) are proven by `test_pi_hal` in the host suite, not here.

Stdlib only; reuses scenario.py's harness (Postgres, the API process, the report).
Exit status is non-zero on any failed assertion.
"""

from __future__ import annotations

import argparse
import os
import queue
import secrets
import shutil
import signal
import subprocess
import sys
import threading
import time
from datetime import timedelta
from pathlib import Path
from typing import Callable, Optional

sys.path.insert(0, str(Path(__file__).resolve().parent))
import scenario as S  # noqa: E402  (the shared harness)

ROOT = S.ROOT
COURT_PI = ROOT / "src" / "iot" / "court-box" / ".pio" / "build" / "court_pi" / "program"
# Another build of the same binary — e.g. an arm64 one behind a `qemu-aarch64` wrapper, to run
# this whole scenario against the image a Pi 5 actually executes.
COURT_PI = Path(os.environ["E2E_COURT_PI"]) if os.environ.get("E2E_COURT_PI") else COURT_PI
REPORT = S.REPORT

# Three seeded members, one role each, so every member's QR screen shows exactly one code.
WALKER = "MEM-1001"   # no booking: shows the member-ident code and buys a walk-up at the panel
ONLINE = "MEM-1003"   # booked on court 3: activated online
OFFLINE = "MEM-1002"  # booked on court 1: activated from the roster while the API is down
LATE = "MEM-1004"     # books court 4 and scans while an admin's switch-off is on its way (PI-8's stale case)
# Drawn per run: the members' throwaway passwords live in a database this run creates and drops.
PASSWORD = secrets.token_urlsafe(18)


class PiBox:
    """The court_pi binary in --virtual mode: stdin is the console, stdout the transcript."""

    def __init__(self, cfg: S.Config, api_base: str, api_key: str, mac: str, data: Path, name: str = "pi-box") -> None:
        self.cfg, self.api_base, self.api_key, self.mac, self.data, self.name = cfg, api_base, api_key, mac, data, name
        self.proc: Optional[subprocess.Popen] = None
        self.lines: list[str] = []
        self.lcd: list[list[str]] = []
        self._rows: list[str] = []
        self._lock = threading.Lock()
        self.log = cfg.workdir / f"{name}.log"

    def start(self) -> None:
        self.data.mkdir(parents=True, exist_ok=True)
        argv = [str(COURT_PI), "--virtual", "--api", self.api_base, "--key", self.api_key,
                "--mac", self.mac, "--data", str(self.data)]
        # COURT_TRACE_LINK: the transcript carries the serial protocol between the two halves
        # (`[link] bridge> !PING` marks each heartbeat, `!OFF` a console switch-off; PI-8).
        env = dict(os.environ, COURT_TRACE_LINK="1")
        self.proc = subprocess.Popen(argv, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                                     stderr=subprocess.STDOUT, cwd=str(self.cfg.workdir), env=env)
        threading.Thread(target=self._pump, daemon=True).start()
        self.expect(lambda l: l.startswith("[pi] Crusaders court box"), 10, "the boot banner")
        print(f"  {self.name} started (pid {self.proc.pid}), log {self.log}", flush=True)

    def _pump(self) -> None:
        assert self.proc and self.proc.stdout
        with open(self.log, "a", encoding="utf-8") as sink:
            for raw in self.proc.stdout:
                line = raw.decode("utf-8", errors="replace").rstrip("\n")
                sink.write(line + "\n")
                sink.flush()
                with self._lock:
                    self.lines.append(line)
                    if line.startswith("[lcd] |") and line.endswith("|"):
                        self._rows.append(line[7:-1])
                        if len(self._rows) == 4:
                            self.lcd.append(self._rows)
                            self._rows = []

    def mark(self) -> int:
        with self._lock:
            return len(self.lines)

    def lcd_mark(self) -> int:
        with self._lock:
            return len(self.lcd)

    def console(self, command: str) -> None:
        assert self.proc and self.proc.stdin
        self.proc.stdin.write((command + "\n").encode())
        self.proc.stdin.flush()

    def expect(self, pred: Callable[[str], bool], timeout: float, what: str, mark: int = 0) -> str:
        deadline = time.time() + timeout
        while time.time() < deadline:
            with self._lock:
                for line in self.lines[mark:]:
                    if pred(line):
                        return line
            if self.proc and self.proc.poll() is not None:
                break
            time.sleep(0.05)
        raise S.StepFailed(f"{self.name}: no {what} within {timeout:.0f}s")

    def seen(self, pred: Callable[[str], bool], mark: int = 0) -> bool:
        with self._lock:
            return any(pred(l) for l in self.lines[mark:])

    def expect_glass(self, pred: Callable[[list[str]], bool], timeout: float, what: str, mark: int = 0) -> list[str]:
        deadline = time.time() + timeout
        while time.time() < deadline:
            with self._lock:
                for frame in self.lcd[mark:]:
                    if pred(frame):
                        return frame
            time.sleep(0.05)
        raise S.StepFailed(f"{self.name}: the glass never showed {what} within {timeout:.0f}s")

    def stop(self, sig: int = signal.SIGTERM, timeout: float = 15) -> Optional[int]:
        if not self.proc or self.proc.poll() is not None:
            return self.proc.returncode if self.proc else None
        self.proc.send_signal(sig)
        try:
            return self.proc.wait(timeout)
        except subprocess.TimeoutExpired:
            self.proc.kill()
            return self.proc.wait(5)


def glass_has(frame: list[str], text: str) -> bool:
    return any(text in row for row in frame)


def member_session(w: S.World, number: str) -> tuple[str, str]:
    """(user_id, token) for a seeded member, through the real reset -> login -> change path."""
    members = S.expect_status(w.http.get("/api/v1/admin/members", token=w.admin_token), 200, "members GET").json
    m = next(x for x in members if x["membership_number"] == number)
    reset = S.expect_status(w.http.post(f"/api/v1/admin/members/{m['membership_id']}/reset-password",
                                        token=w.admin_token), 200, f"reset {number}")
    login = S.expect_status(w.http.post("/api/v1/auth/login", {"email": m["email"], "password": reset["temp_password"]}),
                            200, f"login {number}")
    S.expect_status(w.http.post("/api/v1/me/password", {"currentPassword": reset["temp_password"], "newPassword": PASSWORD},
                                token=login["access_token"]), 200, f"{number} chooses a password")
    login = S.expect_status(w.http.post("/api/v1/auth/login", {"email": m["email"], "password": PASSWORD}), 200,
                            f"re-login {number}")
    seed = {"amountMinutes": 300, "reasonCode": "goodwill", "reason": "pi-box seed"}
    S.expect_status(w.http.post(f"/api/v1/admin/minutes/{m['user_id']}/adjust", seed, token=w.admin_token), 200,
                    f"adjust {number}")
    return m["user_id"], login["access_token"]


def qr(w: S.World, token: str, what: str) -> dict:
    return S.expect_status(w.http.post("/api/v1/me/qr/generate", token=token), 200, f"qr {what}").json


def wallet(w: S.World, token: str) -> int:
    return S.mins(S.expect_status(w.http.get("/api/v1/wallet", token=token), 200, "wallet")["balance_minutes"])


def device_row(w: S.World, mac: str) -> list[dict]:
    devices = S.expect_status(w.http.get("/api/v1/admin/devices/", token=w.admin_token), 200, "devices GET").json
    return [d for d in devices if d.get("mac_address") == mac]


def activity(w: S.World, device_id: str) -> list[dict]:
    r = S.expect_status(w.http.get(f"/api/v1/admin/devices/{device_id}/activity", token=w.admin_token), 200, "activity")
    return r.json.get("items", [])


class Run:
    def __init__(self, cfg: S.Config, pg: S.Postgres, db: str) -> None:
        self.cfg, self.pg, self.db = cfg, pg, db
        self.api: Optional[S.ApiProcess] = None
        self.w: Optional[S.World] = None
        self.box: Optional[PiBox] = None
        self.mac = "02" + secrets.token_hex(5)
        self.data = cfg.workdir / "pi-data"
        self.key = ""
        self.device_id = ""
        self.users: dict[str, tuple[str, str]] = {}
        self.codes: dict[str, str] = {}
        self.bookings: dict[str, dict] = {}

    # -- the stack ---------------------------------------------------------------

    def start_api(self, port: Optional[int] = None) -> None:
        self.api = S.ApiProcess(self.cfg, self.pg.connection_string(self.db))
        if port is not None:
            self.api.port = port
            self.api.base = f"http://127.0.0.1:{port}"
        self.api.start()

    def setup(self) -> None:
        S.step("Setup — the club, its key, three members and two bookings, all over the API")
        assert self.api
        self.w = S.World(S.Http(self.api.base))
        S.admin_login(self.w)
        S.seed_and_tune(self.w)
        w = self.w
        self.key = S.expect_status(w.http.get("/api/v1/admin/devices/api-key", token=w.admin_token), 200,
                                   "device api-key").json["api_key"]
        t0 = S.now_utc()
        for court in (1, 2, 3, 4):
            S.ensure_free(w, court, t0 - timedelta(hours=2), t0 + timedelta(hours=3))
        for number in (WALKER, ONLINE, OFFLINE, LATE):
            self.users[number] = member_session(w, number)
        # The walker's code is minted with no booking in reach: the member-ident code.
        ident = qr(w, self.users[WALKER][1], "walker")
        self.codes[WALKER] = ident["code"]
        REPORT.check("setup", "the walker's QR screen shows a member-ident code (no booking in reach)",
                     ident.get("kind") == "ident" and len(ident["code"]) == 12, f"qr={ident}")
        self.bookings[ONLINE] = S.admin_book(w, 3, self.users[ONLINE][0], t0 + timedelta(seconds=60), 3, "court 3, online")
        self.bookings[OFFLINE] = S.admin_book(w, 1, self.users[OFFLINE][0], t0 + timedelta(seconds=60), 3, "court 1, offline")
        for number in (ONLINE, OFFLINE):
            q = qr(w, self.users[number][1], number)
            self.codes[number] = q["code"]
            REPORT.check("setup", f"{number}'s QR screen shows their booking's code",
                         q.get("kind") != "ident" and len(q["code"]) == 12, f"qr={q}")

    # -- the steps -----------------------------------------------------------------

    def boot_and_register(self) -> None:
        S.step("PI-1  A fresh Pi box registers itself on its first heartbeat")
        assert self.w
        self.box = PiBox(self.cfg, self.api.base if self.api else "", self.key, self.mac, self.data)
        mark = self.box.mark()
        self.box.start()
        banner = self.box.expect(lambda l: l.startswith("[pi] Crusaders court box"), 5, "banner", mark)
        REPORT.check("PI-1", "the binary boots as court box 4.1.0 on virtual hardware, from power-on",
                     "4.1.0" in banner and "VIRTUAL" in banner and "power_on" in banner, banner)
        self.box.expect_glass(lambda f: glass_has(f, "SCAN YOUR QR"), 10, "the landing (SCAN YOUR QR)")
        REPORT.check("PI-1", "the relay half paints its own landing (SCAN YOUR QR) before the bridge has said a word", True)
        deadline = time.time() + 20
        rows: list[dict] = []
        while time.time() < deadline and not rows:
            rows = device_row(self.w, self.mac)
            time.sleep(0.5)
        row = rows[0] if rows else {}
        self.device_id = row.get("id", "")
        REPORT.check("PI-1", "the box appears on the admin Devices list by itself, under its MAC, on [1,2,3,4]",
                     len(rows) == 1 and row.get("auto_registered") is True and row.get("court_numbers") == [1, 2, 3, 4],
                     f"row={ {k: row.get(k) for k in ('device_code', 'court_numbers', 'auto_registered')} }")
        REPORT.check("PI-1", "it reports firmware 4.1.0 for both halves (running_version and mega_version)",
                     row.get("running_version") == "4.1.0" and row.get("mega_version") == "4.1.0",
                     f"running={row.get('running_version')} mega={row.get('mega_version')}")
        REPORT.check("PI-1", "it reports the v3 lifeline capabilities the ESP bridge 3.1.0 did (hb:3, key:1, net:1, lcd:2)",
                     {"hb:3", "key:1", "net:1", "lcd:2"} <= set(row.get("capabilities") or []), f"caps={row.get('capabilities')}")
        mega = row.get("mega") or {}
        REPORT.check("PI-1", "the relay half's own report reached the server through the bridge (the `mega` block)",
                     bool(mega), f"mega={mega}")
        # Commissioning: an admin looks at the row the box created and confirms its courts.
        # That acknowledgement is what earns the box the full relay snapshot on every beat
        # (device-api.md §3-§4) — the thing PI-6's restore re-lights from.
        named = S.expect_status(self.w.http.patch(f"/api/v1/admin/devices/{self.device_id}",
                                                  {"name": "Court box (Pi 5)", "court_numbers": [1, 2, 3, 4]},
                                                  token=self.w.admin_token), 200, "acknowledge the box")
        row = (device_row(self.w, self.mac) or [{}])[0]
        REPORT.check("PI-1", "the admin acknowledges the box on the Devices page (named, courts confirmed)",
                     row.get("auto_registered") is False and row.get("name") == "Court box (Pi 5)",
                     f"resp={named.text[:120]}")

    def online_activation(self) -> None:
        S.step("PI-2  A booked member scans: the API decides, court 3 lights")
        assert self.w and self.box
        mark, glass = self.box.mark(), self.box.lcd_mark()
        self.box.console(f"scan {self.codes[ONLINE]}")
        on = self.box.expect(lambda l: l.startswith("[relay] court C ON"), 15, "court C ON", mark)
        REPORT.check("PI-2", "the scan lights court 3 (relay C), driven at pin level HIGH for the ACTIVE HIGH SSRs",
                     "(pin level HIGH)" in on, on)
        REPORT.check("PI-2", "no other court moved", not self.box.seen(
            lambda l: l.startswith("[relay]") and "court C" not in l, mark))
        frame = self.box.expect_glass(lambda f: glass_has(f, "HI "), 10, "the greeting (HI <NAME>)", glass)
        REPORT.check("PI-2", "the glass greets the member by name (HI <NAME>) from the activate answer", True, " / ".join(frame))
        acts = activity(self.w, self.device_id)
        member = self.users[ONLINE][0]
        REPORT.check("PI-2", "the server recorded lights-on for this box, online, in the member's name",
                     any(a.get("action") == "court.lights_on" and not a.get("offline")
                         and (a.get("member") or {}).get("id") == member for a in acts),
                     f"actions={[(a.get('action'), a.get('offline'), (a.get('member') or {}).get('name')) for a in acts]}")

    def walk_up(self) -> None:
        S.step("PI-3  A member with no booking scans, picks court 2 and 15 minutes at the panel")
        assert self.w and self.box
        token = self.users[WALKER][1]
        before = wallet(self.w, token)
        mark, glass = self.box.mark(), self.box.lcd_mark()
        self.box.console(f"scan {self.codes[WALKER]}")
        self.box.expect_glass(lambda f: glass_has(f, "PICK A COURT") or glass_has(f, "PICK COURT"), 15,
                              "PICK A COURT", glass)
        REPORT.check("PI-3", "a recognised member with nothing booked is asked to pick a court", True)
        self.box.console("btn B")
        time.sleep(0.6)
        self.box.console("btn 1")
        on = self.box.expect(lambda l: l.startswith("[relay] court B ON"), 20, "court B ON", mark)
        REPORT.check("PI-3", "court B then the first duration key buys the walk-up and lights court 2", True, on)
        time.sleep(1.0)
        after = wallet(self.w, token)
        REPORT.check("PI-3", "the member paid exactly 15 minutes for 15 minutes of light (P13: a booking costs its minutes)",
                     before - after == 15, f"{before} -> {after}")

    def offline_activation(self) -> None:
        S.step("PI-4  The server goes down; a booked member scans and the ROSTER lights court 1")
        assert self.w and self.box and self.api
        port = self.api.port
        self.api.stop()
        REPORT.check("PI-4", "the API is stopped", self.api.proc is not None and self.api.proc.poll() is not None)
        mark = self.box.mark()
        self.box.console(f"scan {self.codes[OFFLINE]}")
        on = self.box.expect(lambda l: l.startswith("[relay] court A ON"), 20, "court A ON from the roster", mark)
        REPORT.check("PI-4", "with no API the box decides from its cached roster and lights court 1 (relay A)", True, on)
        S.step("PI-5  The server comes back; the queued activation is delivered and is attendance")
        self.start_api(port=port)
        self.w.http = S.Http(self.api.base)
        S.admin_login(self.w)
        deadline = time.time() + 90
        offline: list[dict] = []
        while time.time() < deadline and not offline:
            offline = [a for a in activity(self.w, self.device_id) if "activat" in (a.get("action") or "") and a.get("offline")]
            time.sleep(1.0)
        REPORT.check("PI-5", "the box's event queue delivered the offline activation once the API was back (attendance)",
                     len(offline) == 1, f"offline activations={offline}")
        ledger = S.expect_status(self.w.http.get(f"/api/v1/admin/ledger?userId={self.users[OFFLINE][0]}&limit=200",
                                                 token=self.w.admin_token), 200, "ledger").json
        rows = [r for r in ledger if r.get("relatedBookingId") == self.bookings[OFFLINE]["id"]]
        REPORT.check("PI-5", "the offline member's ledger holds only the booking charge: attended, so no refund and no penalty",
                     len(rows) == 1 and rows[0]["type"] == "BookingCharge", f"rows={[(r['type'], r['signedAmountMinutes']) for r in rows]}")

    def restart(self) -> None:
        S.step("PI-6  The box is stopped and started: dark on the way out, lit again from its records")
        assert self.w and self.box
        # The box keeps the last accepted answer on disk (st/beat.bin, the ESP's LittleFS
        # record). Wait for one that carries the snapshot the acknowledgement earned.
        beat = self.data / "st" / "beat.bin"
        deadline = time.time() + 75
        while time.time() < deadline and not (beat.exists() and b'"courts"' in beat.read_bytes()):
            time.sleep(1.0)
        REPORT.check("PI-6", "the box has persisted an accepted answer carrying the relay snapshot (`courts`)",
                     beat.exists() and b'"courts"' in beat.read_bytes())
        mark = self.box.mark()
        code = self.box.stop(signal.SIGTERM)
        REPORT.check("PI-6", "SIGTERM (docker stop) ends the process cleanly", code == 0, f"exit={code}")
        offs = {c for c in "ABC" if self.box.seen(lambda l, c=c: l.startswith(f"[relay] court {c} OFF"), mark)}
        REPORT.check("PI-6", "every lit court is switched OFF on the way out", offs == set("ABC"), f"off={sorted(offs)}")
        self.box = PiBox(self.cfg, self.api.base if self.api else "", self.key, self.mac, self.data, name="pi-box-2")
        self.box.start()
        banner = self.box.expect(lambda l: l.startswith("[pi] Crusaders court box"), 5, "banner")
        REPORT.check("PI-6", "the restart knows how the last run ended (`external`: stopped, not crashed, not power)",
                     "last stop: external" in banner, banner)
        lit = set()
        # device-api.md §4: "the bridge sends !WANT within seconds of !BOOT". Ten, here.
        deadline = time.time() + 10
        while time.time() < deadline and lit != set("ABC"):
            lit = {c for c in "ABC" if self.box.seen(lambda l, c=c: l.startswith(f"[relay] court {c} ON"))}
            time.sleep(0.2)
        REPORT.check("PI-6", "with no scan at all, the restored snapshot re-lights the three live courts (A, B, C) "
                             "within 10 s of start (bridge 3.1.1's owed !WANT)",
                     lit == set("ABC"), f"lit={sorted(lit)}")
        REPORT.check("PI-6", "court D, which nobody holds, stays dark",
                     not self.box.seen(lambda l: l.startswith("[relay] court D ON")))
        rows = device_row(self.w, self.mac)
        REPORT.check("PI-6", "it is the same box to the server: one Devices row for the MAC, not a second registration",
                     len(rows) == 1 and rows[0].get("id") == self.device_id, f"rows={len(rows)}")
        time.sleep(2)
        row = (device_row(self.w, self.mac) or [{}])[0]
        REPORT.check("PI-6", "and it reports what the boot restored (restore_report warm)",
                     row.get("restore_report") == "warm", f"restore_report={row.get('restore_report')}")

    # -- switching a court from the console (device-api.md §15) ---------------------

    def remote(self, court: int) -> dict:
        board = S.expect_status(self.w.http.get("/api/v1/admin/control-board", token=self.w.admin_token), 200,
                                "control board").json
        tile = next((c for c in board.get("courts", []) if c.get("court_number") == court), {})
        return tile.get("remote") or {}

    def wait_remote(self, court: int, states: set[str], timeout: float) -> dict:
        deadline = time.time() + timeout
        last: dict = {}
        while time.time() < deadline:
            last = (self.remote(court).get("last") or {})
            if last.get("state") in states:
                return last
            time.sleep(1.0)
        return last

    def sql(self, query: str) -> str:
        """One value from this run's database (the off's answer is not on any admin surface verbatim)."""
        cfg = self.cfg
        env = dict(os.environ, PGPASSWORD=cfg.pg_password)
        r = subprocess.run(["psql", "-h", cfg.pg_host, "-p", str(cfg.pg_port), "-U", cfg.pg_user, "-d", self.db,
                            "-Atc", query], env=env, capture_output=True, text=True)
        return r.stdout.strip() if r.returncode == 0 else f"<psql failed: {r.stderr.strip()}>"

    def answer_of(self, cmd: Optional[str]) -> str:
        """What the box answered a console off in `lights_off_done`, by its eight-hex command id."""
        if not cmd or len(cmd) != 8 or any(c not in "0123456789abcdef" for c in cmd):
            return f"<no command id: {cmd!r}>"
        return self.sql(f'select "Result" from court_light_commands where "Kind" = 1 '
                        f"and replace(\"Id\"::text, '-', '') like '{cmd}%'")

    def next_beat(self, timeout: float = 45) -> None:
        """Returns just after the box's next heartbeat: the bridge `!PING`s its other half right before each one."""
        assert self.box
        mark = self.box.mark()
        self.box.expect(lambda l: l.startswith("[link] bridge> !PING"), timeout, "a heartbeat (!PING)", mark)
        time.sleep(1.5)  # the beat's answer is in and adopted

    def dropped_faults(self) -> list[dict]:
        r = S.expect_status(self.w.http.get("/api/v1/admin/monitoring/errors?code=relay_cmd_dropped&limit=100",
                                            token=self.w.admin_token), 200, "monitoring errors")
        return [row for row in r.json.get("rows", []) if row.get("device_id") == self.device_id]

    def console_switch(self) -> None:
        S.step("PI-8  An admin switches court 4 on and off from the Control board (device-api.md §15)")
        assert self.w and self.box
        w = self.w
        caps = set((device_row(w, self.mac) or [{}])[0].get("capabilities") or [])
        REPORT.check("PI-8", "the box names rc:1 in caps, so the console may switch it off", "rc:1" in caps, f"caps={sorted(caps)}")
        before = self.remote(4)
        REPORT.check("PI-8", "the dark court's tile offers switch-on, bounded by the API's max_minutes",
                     before.get("can_switch_on") is True and before.get("max_minutes") == 90, f"remote={before}")

        # ON: a free, checked-in club session the snapshot lists; the box's reconcile lights it.
        mark, pressed = self.box.mark(), time.time()
        on = S.expect_status(w.http.post("/api/v1/admin/courts/4/lights/on", {"minutes": 3, "reason": "e2e: court check"},
                                         token=w.admin_token), 200, "switch court 4 on")
        session = on.json.get("booking_id")
        REPORT.check("PI-8", "switch-on answers the command, the club session and the tile's remote block (state sent)",
                     bool(on.json.get("command")) and bool(session) and (on.json.get("remote") or {}).get("last", {}).get("state") == "sent",
                     f"answer={on.json}")
        lit = self.box.expect(lambda l: l.startswith("[relay] court D ON"), 75, "court D ON from the snapshot", mark)
        took = time.time() - pressed
        # heartbeatSeconds is 30 for the run (scenario.seed_and_tune); a few seconds for the Mega half.
        REPORT.check("PI-8", "the box lights relay D on its next heartbeat, with no scan (the snapshot reconcile)",
                     took <= 30 + 5, f"{lit} after {took:.1f}s")
        last = self.wait_remote(4, {"confirmed"}, 45)
        REPORT.check("PI-8", "relay_state confirms it: the read model says confirmed, with confirmed_at",
                     last.get("state") == "confirmed" and bool(last.get("confirmed_at")) and last.get("kind") == "on",
                     f"last={last}")

        # STALE: an off issued for the club session, and a member's game lit on the court before
        # the box hears it. The box must leave the member's game alone and answer `stale`.
        self.next_beat()
        mark = self.box.mark()
        stale_off = S.expect_status(w.http.post("/api/v1/admin/courts/4/lights/off", {"reason": "e2e: session over"},
                                                token=w.admin_token), 200, "switch court 4 off (to go stale)")
        session_end = S.now_utc() + timedelta(minutes=3)
        late = S.admin_book(w, 4, self.users[LATE][0], session_end, 1, "court 4, scanned while an off is pending")
        code = qr(w, self.users[LATE][1], LATE)["code"]
        self.box.console(f"scan {code}")
        granted = self.box.expect(lambda l: l.startswith("[link] bridge> !ON"), 15, "the member's own !ON", mark)
        REPORT.check("PI-8", "a member booked on court 4 scans while the off is on its way, and the box grants it",
                     True, granted)
        cmd = stale_off.json.get("command")
        last = self.wait_remote(4, {"stale", "confirmed", "not_confirmed"}, 70)
        REPORT.check("PI-8", "an off whose game was replaced before the box heard it is answered `stale`, not carried out",
                     last.get("state") == "stale" and self.answer_of(cmd) == "stale",
                     f"last={last} cmd={cmd} result={self.answer_of(cmd)}")
        REPORT.check("PI-8", "the member's game stays lit (no !OFF reached relay D)",
                     not self.box.seen(lambda l: l.startswith("[relay] court D OFF"), mark))

        # OFF: the server ends the member's game; the box opens the relay, answers `off`, and the
        # snapshot — which no longer lists the game — never lights it again.
        self.next_beat()
        mark = self.box.mark()
        off = S.expect_status(w.http.post("/api/v1/admin/courts/4/lights/off", {"reason": "e2e: nobody on court"},
                                          token=w.admin_token), 200, "switch court 4 off")
        REPORT.check("PI-8", "the off names the member's game the snapshot lit (its booking)",
                     off.json.get("booking_id") == late["id"], f"answer={off.json}")
        sent = self.box.expect(lambda l: l.startswith("[link] bridge> !OFF"), 45, "the bridge's !OFF", mark)
        dark = self.box.expect(lambda l: l.startswith("[relay] court D OFF"), 10, "court D OFF", mark)
        REPORT.check("PI-8", "the box sends !OFF and relay D goes dark within a heartbeat", True, f"{sent} / {dark}")
        last = self.wait_remote(4, {"confirmed", "not_confirmed", "stale"}, 45)
        result = self.answer_of(off.json.get("command"))
        REPORT.check("PI-8", "lights_off_done acknowledged it `off`, and the read model says confirmed, with confirmed_at",
                     result == "off" and last.get("state") == "confirmed" and last.get("kind") == "off"
                     and bool(last.get("confirmed_at")), f"result={result} last={last}")
        relit_mark = self.box.mark()
        for _ in range(3):
            self.next_beat()
        REPORT.check("PI-8", "three more heartbeats, and the snapshot does not re-light court 4",
                     not self.box.seen(lambda l: l.startswith("[relay] court D ON"), relit_mark))
        dropped = self.dropped_faults()
        REPORT.check("PI-8", "no relay_cmd_dropped fault was filed for this box (the !CFG set drains after acknowledgement)",
                     not dropped, f"faults={[(d.get('code'), d.get('count')) for d in dropped]}")

    def finish(self) -> None:
        S.step("PI-7  Stop: dark")
        assert self.box
        mark = self.box.mark()
        code = self.box.stop(signal.SIGTERM)
        offs = {c for c in "ABC" if self.box.seen(lambda l, c=c: l.startswith(f"[relay] court {c} OFF"), mark)}
        REPORT.check("PI-7", "the final stop is clean and leaves every court dark", code == 0 and offs == set("ABC"),
                     f"exit={code} off={sorted(offs)}")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.parse_args()
    cfg = S.Config()
    cfg.workdir = cfg.workdir.parent / ("pi-" + cfg.workdir.name)
    cfg.workdir.mkdir(parents=True, exist_ok=True)
    print(f"pi-box e2e: worktree {ROOT}\n  scratch {cfg.workdir}")
    if not COURT_PI.exists():
        print("  building court_pi (pio run -e court_pi) ...", flush=True)
        r = subprocess.run([cfg.pio, "run", "-d", str(ROOT / "src" / "iot" / "court-box"), "-e", "court_pi"],
                           capture_output=True, text=True)
        if r.returncode != 0 or not COURT_PI.exists():
            print((r.stdout + r.stderr)[-3000:])
            return 1

    pg = S.Postgres(cfg)
    db = "e2e_pi_" + time.strftime("%Y%m%d_%H%M%S") + "_" + secrets.token_hex(2)
    run = Run(cfg, pg, db)
    try:
        pg.ensure()
        if not cfg.skip_build:
            S.ApiProcess(cfg, "").build()
        run.start_api()
        print(f"  fresh database {db}")
        S.run_step(run.setup, "setup")
        S.run_step(run.boot_and_register, "PI-1")
        S.run_step(run.online_activation, "PI-2")
        S.run_step(run.walk_up, "PI-3")
        S.run_step(run.offline_activation, "PI-4")
        S.run_step(run.restart, "PI-6")
        S.run_step(run.console_switch, "PI-8")
        S.run_step(run.finish, "PI-7")
    except S.StepFailed as e:
        REPORT.check("infra", f"environment: {e}", False)
    finally:
        if run.box:
            run.box.stop(signal.SIGKILL)
        if run.api:
            run.api.stop()

    print(REPORT.summary(), flush=True)
    failed = bool(REPORT.failed)
    if failed:
        print("\nlast HTTP exchanges:")
        for ex in REPORT.exchanges[-12:]:
            print("  " + ex.compact().replace("\n", "\n  "))
        if run.api:
            print(f"\nAPI log tail ({run.api.log}):\n" + run.api.tail())
        print(f"\nscratch kept at {cfg.workdir}; database kept: {db}")
    else:
        shutil.rmtree(cfg.workdir, ignore_errors=True)
        if not cfg.keep_db:
            pg.drop(db)
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
