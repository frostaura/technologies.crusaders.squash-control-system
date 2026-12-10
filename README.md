# Crusaders Squash Control System

**Book a court on your phone. Scan in at the court. The lights come on.**

A booking and court-lighting system for squash and other racquet-sport clubs. Members buy
playing minutes, book courts from their phones, and switch the court lights on themselves by
scanning a code at the court — no keys, no paper sheet at the front desk, no honour-system
payments. The club's committee gets one console to run the lot.

It is being built for **Crusaders Squash Club**, its first customer, and is designed
from day one so the same system can serve any number of clubs, each with its own members,
prices and settings, fully separated from one another.

> **Status:** feature-complete and fully tested in software, but **not yet live** at the club —
> see [Before this goes live](#before-this-goes-live).

## The problem it solves

At most clubs, court time runs on WhatsApp groups, a paper sheet and trust. Courts sit dark
during slots someone has booked and not turned up for; money is chased by hand and never quite
reconciles; and whoever holds the light keys decides who plays.

This system replaces that with one source of truth:

- **A booking is paid for when it is made**, from minutes the member has already bought.
- **Turning up is a recorded event at the court**, not someone's word — so a no-show is a fact,
  not an argument.
- **Every minute that moves is on a ledger** that can be replayed line by line to settle any
  dispute.

## How it works

```mermaid
flowchart LR
    A[Buy minutes<br/>in the app, via PayFast] --> B[Book a court<br/>costs its playing minutes]
    B --> C[Scan your code<br/>at the court box]
    C --> D[The court lights<br/>switch on]
    D --> E[Receipt by email]
```

1. **Buy minutes.** Members buy minute packages in rand through PayFast, South Africa's
   payment gateway. Packages and discounts are set by the club, and can differ per member group
   (juniors, seniors, social members — whatever the club defines).
2. **Book.** The booking grid shows which courts are free and who is playing, by photo and name
   only — no phone numbers or email addresses are ever shown to other members. A 45-minute
   booking costs 45 minutes; nothing more.
3. **Bring friends.** Add up to three partners, split the cost however you like, and send invites
   that work over WhatsApp. Guests can be named without needing an account.
4. **Play.** At the court, each member's phone shows a code that changes every 30 seconds. Scan
   it at the court box and that court's lights come on. If the club's internet goes down, the box
   still knows who is booked and lets them play.
5. **Cancel if you must.** Cancelling early refunds every minute; cancelling late keeps a
   penalty the club sets. Once the lights have been on, the booking is played.

Every event that affects a member — a booking, a cancellation, a payment, a penalty — sends
them an email.

## What's in it

**For members** — a mobile app (installable from the browser, light and dark themes)
- Sign in with a password or a passkey (Face ID, fingerprint or device PIN)
- A wallet of minutes with full history and receipts
- Book, cancel and invite partners; split costs; see what you owe and are owed
- A personal record of results, streaks and badges — private to you, never a public leaderboard
- One rotating member code that opens the club's doors and lights the courts

**For the club** — an admin console
- Approve and manage members, and organise them into groups with their own prices and booking rules
- Configure courts, opening hours, slot lengths, penalties and booking windows — no developer needed
- Act on any member's behalf (book, cancel, sell minutes at the desk), with every such action
  recorded as "admin X did this for member Y"
- Watch the court boxes and door controllers, and see a log of who came through which door
- Reports and exports, plus webhooks so other club systems can follow what happens

**At the club** — hardware
- A **court box** on a Raspberry Pi 5: one relay per court's lights, buttons, a small display
  and a QR scanner
- An optional **door controller** per door (a small ESP32 board with a scanner and a lock relay)

## Who it's for

- **Members** of a club who want to book and play without chasing anyone.
- **Club committees** — the court manager, the treasurer — who want the money to balance
  and the courts to be used.
- **Other clubs.** Every club is its own tenant with its own data; one club can never see another's.
  Crusaders Squash Club is the first.

## Privacy and trust

- The booking grid shows **photo and name only**. Contact details stay private.
- Members' play records are theirs alone. Nothing is public and nothing nags.
- Every money movement and every admin action is logged and auditable.
- Payments go through the club's own PayFast account; email goes out through the club's own mail
  server. Those are the only paid outside services the system uses.

---

## For developers

A FrostAura Technologies project. The detailed specifications live in [`docs/specs/`](./docs/specs/);
[`docs/specs/feature-spec.md`](./docs/specs/feature-spec.md) is the functional reference and
[`docs/charter.md`](./docs/charter.md) the original charter. Two illustrated, founder-facing pages
explain the system visually: [`docs/court-lights-flows.html`](./docs/court-lights-flows.html)
(every path from a booking to a lit court) and [`docs/system-blueprint.html`](./docs/system-blueprint.html)
(the whole system on one page). Contributor and agent conventions are in [`CLAUDE.md`](./CLAUDE.md).

### Stack
- **Backend:** ASP.NET Core 10, EF Core, PostgreSQL 16, JWT + Passkeys
- **Frontend:** React 19 + TypeScript + Vite + Tailwind, shadcn/ui on Radix, light and dark themes — tokens and components per [`docs/specs/design-system.md`](./docs/specs/design-system.md).
- **Payments:** PayFast (ZAR), per-tenant merchant credentials — see [`docs/specs/payments-payfast.md`](./docs/specs/payments-payfast.md). Pinned against a fixture corpus generated by an independent implementation ([`src/contracts/payfast/`](./src/contracts/payfast/))
- **Biometric peripheral:** abstracted via `IBiometricDevice` — see [`docs/specs/biometric-abstraction.md`](./docs/specs/biometric-abstraction.md)
- **Lights:** the court box is a **Raspberry Pi 5** — four SSR outputs, eight buttons, a 20×4 I²C LCD and a GM65 QR scanner — running the same court-box firmware as one Linux process beside the web stack; see [Running it at a club](#running-it-at-a-club--one-raspberry-pi-5) below and [`src/iot/court-box/README.md`](./src/iot/court-box/README.md). The previous WeMos Mega 2560 + ESP8266 box still builds from the same sources
- **Doors:** one ESP32 per door — QR scanner, one relay on the lock — asking the same API who may come in — see [`src/iot/door-gate/README.md`](./src/iot/door-gate/README.md)
- **Deploy:** GitHub Actions → multi-arch images → Docker Hub, where **CI stops by decision** — there is no redeploy job. Every main push publishes an immutable `sha-<commit>` release of all three images (`:latest` follows, forward only); pinning the club's Portainer stack to one is a **manual** step with its own runbook ([`docs/runbooks/redeploy-and-rollback.md`](./docs/runbooks/redeploy-and-rollback.md)), and the stack backs itself up daily ([`docs/runbooks/backup-and-restore.md`](./docs/runbooks/backup-and-restore.md)); members reach it through the stack's own Cloudflared tunnel — see [`docs/specs/deployment.md`](./docs/specs/deployment.md) and [`docs/go-live-checklist.md`](./docs/go-live-checklist.md) §2

### Quick start (local dev)
```bash
git clone https://github.com/frostaura/technologies.crusaders.squash-control-system.git
cd technologies.crusaders.squash-control-system
cp .env.example .env       # then edit secrets
make install               # restore backend + npm install frontend
make up                    # docker compose: backend + frontend + postgres + mailhog + gateway
```

App: http://localhost:8088 · Mailhog: http://localhost:8025

### Common tasks
```bash
make build            # lint + build backend, frontend and every firmware target (the Pi box included)
make test             # unit tests: backend, frontend and firmware
make test-integration # postgres-backed boundary tests — real SQL, real migrations
make test-iot-asan    # the firmware suite under ASAN + UBSAN
make test-e2e-pi      # the Raspberry Pi 5 court box end to end against the real API
make test-pi-arm64    # the Pi box and its drivers built for arm64 and run under qemu
make test-e2e         # Playwright, mobile and desktop
make complexity       # cyclomatic complexity across C++, C# and TypeScript
make virt-up          # fake PayFast + device simulator, as plain processes
make down             # stop stack
make down-reset       # stop and clear volumes
```

`make test-integration` needs `API_BOUNDARY_TEST_CONNECTION_STRING`; without it those tests
skip, which is correct everywhere except the job that exists to run them — see
`REQUIRE_BOUNDARY_TESTS`.

### Repository layout
```
src/backend/    .NET 10 solution (Api + Tests)
src/frontend/   React + Vite + Tailwind, shadcn/ui primitives on Radix
src/iot/        Firmware tree — one PlatformIO project per device plus shared/
                (court-box/ is the court light box: court_pi on the Raspberry Pi 5,
                and the earlier ATmega2560 + ESP8266 pair from the same sources)
src/contracts/  Wire-protocol corpus shared by the firmware and backend tests
test/           e2e-device/ (the hardware-free end-to-end proof) and
                virtualization/ (the PayFast imposter and its docs)
docs/           Charter + specs (canonical reference)
.github/        CI workflow
nginx/          The gateway: nginx.conf plus the Dockerfile that bakes it in
Makefile        The entry point for every task — there is no scripts/ directory
```

## Running it at a club — one Raspberry Pi 5

One Raspberry Pi 5 runs everything at the club, as **two Portainer stacks**:

| Stack | File | What it is |
|---|---|---|
| the club | [`docker-compose.prod.yml`](./docker-compose.prod.yml) | web app, API, Postgres, daily backup, gateway on `:8088`, Cloudflare tunnel — published multi-arch images |
| the court box | [`docker-compose.court-pi.yml`](./docker-compose.court-pi.yml) | the court lights: relays, buttons, LCD, scanner — built from this repo on the Pi |

They are separate so that redeploying the web app never switches a court's lights off. The wiring is
the bench sheet, encoded in [`pi_hal/PinMap.h`](./src/iot/court-box/lib/pi_hal/include/pi_hal/PinMap.h):
SSRs on GPIO 17/27/22/23 (courts A–D), court buttons on GPIO 5/6/13/19, 15/30/45/60-minute buttons on
GPIO 26/16/20/21 (all to GND), the LCD on I²C-1 through the PCA9306, the scanner's TX on GPIO 15.

**1. Prepare the Pi (once).** Flash **Raspberry Pi OS Lite (64-bit)** with Raspberry Pi Imager (set the
hostname, user, SSH and WiFi there, or use Ethernet), and give the Pi a DHCP reservation on the router. Then:

```bash
sudo raspi-config nonint do_i2c 0          # I2C on (the LCD)
sudo raspi-config nonint do_serial_cons 1  # NO login console on the serial port (the scanner's)
sudo tee -a /boot/firmware/config.txt <<'EOF'
dtparam=i2c_arm=on
dtparam=uart0=on
gpio=17,27,22,23=op,dl
EOF
sudo reboot
```

`uart0=on` puts the scanner on `/dev/ttyAMA0`; `gpio=…=op,dl` drives the four SSR inputs LOW from the
first instant of boot, before anything else runs. After the reboot all four devices must exist:
`ls /dev/gpiochip0 /dev/i2c-1 /dev/ttyAMA0 /dev/watchdog`, and `sudo apt install -y i2c-tools &&
sudo i2cdetect -y -r 1` shows the LCD at `27` (or `3f`).

**2. Docker and Portainer (once).**

```bash
curl -fsSL https://get.docker.com | sh
docker volume create portainer_data
sudo docker run -d --name portainer --restart=always -p 9443:9443 \
  -v /var/run/docker.sock:/var/run/docker.sock -v portainer_data:/data portainer/portainer-ce:lts
```

Open `https://<pi>:9443` and create the admin user.

**3. The club stack.** Portainer → *Stacks* → *Add stack* → *Web editor*: paste
[`docker-compose.prod.yml`](./docker-compose.prod.yml), replace every `CHANGE-ME`, and under *Environment
variables* set `CRUSADERS_IMAGE_TAG=sha-<commit>` (the release to run). Deploy. The web app answers on
`http://<pi>:8088`. Releases, rollbacks and backups follow
[`docs/runbooks/redeploy-and-rollback.md`](./docs/runbooks/redeploy-and-rollback.md) and
[`docs/runbooks/backup-and-restore.md`](./docs/runbooks/backup-and-restore.md).

**4. The court box stack.** In the web app: *Admin → Devices → Device API key* — copy it. Then Portainer →
*Stacks* → *Add stack* → *Repository*: this repository's URL (with a read-only access token if it is
private), reference `refs/heads/main`, compose path `docker-compose.court-pi.yml`, and one environment
variable, `COURT_DEVICE_API_KEY=<the key>`. Deploy — the first build takes a few minutes on the Pi. Without
Portainer, the same from a clone on the Pi:

```bash
COURT_DEVICE_API_KEY=<the key> docker compose -f docker-compose.court-pi.yml up -d --build
```

The box talks to the club stack on `http://127.0.0.1:8088` (override with `COURT_API_BASE_URL`). Its MAC is
its identity at the API, which is why the stack uses host networking.

**5. Check it.**
- The LCD shows `SCAN YOUR QR` and then `READY hh:mm`. The court box's log (Portainer → *Containers* →
  `…-court-box-1` → *Logs*) shows `relays on GPIO 17/27/22/23 …`, `LCD answered at 0x27` and
  `watchdog /dev/watchdog armed`.
- *Admin → Devices* lists the box (`box-xxxxxx`, version 4.0.0). **Name it and confirm its courts** — that
  acknowledgement is what lets the box re-light a live court after a restart or a power cut.
- Scan a member's booking QR: that court's SSR switches on, and the glass greets the member.

**Updating the court box:** Portainer → the stack → *Pull and redeploy* (it rebuilds). A restart switches
the lights off for a second or two, then the box re-lights every court the server says is live.

| Symptom | Cause |
|---|---|
| Container exits: `no gpiochip labelled pinctrl-rp1` | not a Pi 5, or a pre-6.6 kernel: set `COURT_GPIOCHIP_HOST=/dev/gpiochip4` |
| `cannot open /dev/i2c-1` / no LCD answered | I2C not enabled, or SDA/SCL/the PCA9306's 3.3 V (pin 1) |
| scans do nothing, `cannot open /dev/ttyAMA0` | `dtparam=uart0=on` missing, or a serial console still on it |
| `OUT OF SERVICE / SEE THE DESK` on the glass | the bridge half has stopped talking: read the log, then restart the stack |
| `NO SERVER` on the glass | the club stack is down, or `COURT_API_BASE_URL` is wrong |

Developing it — the virtual console (`--virtual`), the end-to-end run and the arm64 checks — is in
[`src/iot/court-box/README.md`](./src/iot/court-box/README.md#raspberry-pi-5-court_pi).

## Before this goes live

Every phase is built and the suites are green — which is not the same as done, and this
repository has the receipts: three adversarial passes have each found real defects in code
that was already passing. The one kept on disk as evidence is
**[`docs/reviews/adversarial-e2e-review.md`](./docs/reviews/adversarial-e2e-review.md)** —
its finding ids are what the device end-to-end suite and this checklist decode against. What
each later round established lives in the memory store, not in a report.

What remains beyond that needs physical access, a live credential, or a person's decision —
including one **safety** question about whether the relays switch a contactor or the
lighting load directly, which gates everything else.

**[`docs/go-live-checklist.md`](./docs/go-live-checklist.md)** is the list, ordered by what
stops go-live first, with the consequence of skipping each item written next to it.

## License
[MIT](./LICENSE) · © FrostAura Global (Pty) Ltd.
