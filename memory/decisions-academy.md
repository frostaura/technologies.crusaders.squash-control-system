---
name: technologies-crusaders-squash-control-system-decisions-academy
description: "The Crusaders Academy (2026-12-15): Players + Administrators paths from docs/academy, captured screens, Pages on push to main; parity with the product enforced by the build (every route taught, every quote in source). Pages must be switched on once by Dean."
type: decision
last_verified: 2026-12-15
---

# Decisions — the Crusaders Academy

**What it is.** The product's documentation and step-by-step training, modelled on Endgame's academy
(`frostaura/technologies.fa.endgame`, ARCH-010) and deliberately smaller: two learning paths —
**Players** (`docs/academy/players.md`, `PLY-nn`) and **Administrators** (`docs/academy/admins.md`,
`ADM-nn`) — built by `src/academy` (Vite + React, the frontend's own Tailwind theme as a preset)
into a static site with hash routing, published to
`https://frostaura.github.io/technologies.crusaders.squash-control-system/` by
`.github/workflows/academy.yml`. *Why smaller than Endgame:* Endgame plays each step in a live,
scripted copy of its console; this product has far fewer capabilities, and one captured picture
per lesson beside the steps teaches it without a second runtime to keep in step.

**Founder direction (2026-12-15): published automatically, exactly like Endgame, with 100% parity
with the product, as the default way the project is maintained.** Hence:

- **Published on every push to `main`** that touches `docs/academy`, `src/academy`, `src/frontend`
  or the workflow; built and tested (never published) on every PR touching them. No schedule.
- **Parity is a build failure, not a review comment** (`src/academy/tools/parity.ts`, run by
  `npm run content`, so lint, build and CI all stop on it):
  1. every page route in `src/frontend/src/App.tsx` (redirects, `/dev/primitives` and `*` aside)
     is named as a `/address` by some lesson;
  2. every on-screen label a lesson quotes as **"…"** is found in the frontend's source or the
     firmware's (`src/iot/{court-box,door-gate,shared}`) — literally, joined across `"…" + "…"`,
     or as a template with its values filled in, sentence by sentence.
  `src/academy/parity-exempt.json` holds reasoned exceptions and only ever shrinks; an exemption
  for a route that no longer exists fails the build. *Why mechanical:* the rule in `CLAUDE.md`
  alone is the kind that drifts — the first run of the check found five quotes in freshly written
  lessons that the code did not say (one was "at the court box" where the app says "at the court").
- **Pictures are captured, never drawn, and never committed.** `src/frontend/academy-shots/`
  drives the real frontend (Vite) in Chromium with the API answered from fixtures — the e2e
  suite's `serveApi` mechanism, no backend — on a Pixel 7 for player screens and a 1280×800
  laptop for admin screens, into `src/academy/public/shots/` (git-ignored). A capture fails if any
  API read went unanswered, so a broken screen cannot be photographed as if it were fine. The
  Pages build is strict (`ACADEMY_STRICT=1`): a lesson naming a screen that was not captured fails.
- **Progress lives in the reader's browser only** (`localStorage`); the site makes no network call
  but to its own files.

**Not done / open.**
- **GitHub Pages is not yet switched on for the repository.** It cannot be from an agent session
  (the Pages settings API is not reachable through the session proxy). Dean: Settings → Pages →
  Build and deployment → Source: **GitHub Actions**, once. Until then the deploy job fails at
  `deploy-pages` while the build job still proves the academy.
- No PDF, no live console, no per-step pictures (Endgame has all three); add them only if the
  product's capability count grows to need them.
