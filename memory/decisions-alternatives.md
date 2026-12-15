---
name: technologies-crusaders-squash-control-system-decisions-alternatives
description: "Alternative interfaces (2026-12-15): three novel UI proposals — Ask the club (chat), One thing at a time (priority deck), The clubhouse (live floor plan) — as working prototypes in the academy's Alternatives menu; the product is unchanged until one is chosen."
type: decision
last_verified: 2026-12-15
---

# Decisions — alternative interfaces in the academy

**Founder direction (2026-12-15):** the current interface feels convoluted for non-technical club
folk. Produce at least three completely different interfaces, designed blind to the current one,
offering the same capabilities (new ones allowed where a concept needs them), and publish them in
the academy under an Alternatives menu so they can be browsed — **no change to the product until
one is settled on.**

**What exists** (`src/academy/src/alternatives/`, routes `#/alternatives` and `#/alternatives/<id>`):

- **Ask the club** (`ask`) — one conversation for players and admins; answers are action cards.
  Needs a language model behind `intent.ts`'s intents in a real build; WhatsApp/voice optional.
- **One thing at a time** (`now`) — a ranked stack of single cards (code at game time, invite,
  applicant, fault…) and an "I want to…" one-question-per-screen wizard. Needs a priority engine
  and a "your usual" suggestion.
- **The clubhouse** (`clubhouse`) — a live floor plan (courts glow when lit, faults on the court,
  shut doors drawn shut) with a clock that drags through the next days; booking is "go to the
  time, tap the free court". Needs a per-club layout editor.

**Rules that hold them honest:**
- All three drive **one pretend club** (`club.ts`, pure `act(club, action)`), so the product's
  member-facing rules are the same in each: whole minutes, charge at booking, refund less the
  floor()ed late penalty, nothing back once checked in, refusals said in words, admin acts on the
  change record. Nothing calls a server.
- `catalog.ts` lists the capabilities with the lessons that teach them; `alternatives.test.ts`
  fails if any `PLY-`/`ADM-` lesson is named by no capability, or a concept does not say how it
  does every capability. Each "how" is marked **Try it** (built in the prototype) or **Described**.
- These pages are **proposals, not the product**, so the academy's parity check (routes/quotes)
  does not apply to them and they are labelled so on every page. *Why:* parity exists so lessons
  describe the shipped app; a proposal by definition does not.

**Open:** which concept (or blend) to build is Dean's call; once chosen, it needs its own spec and
the academy lessons rewritten for it, and the Alternatives section either retired or kept for the
losers' record.
