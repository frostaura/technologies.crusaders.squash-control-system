# The Crusaders Academy — source

Everything a **player** and a **club administrator** can do in Crusaders Squash Control System,
written as one flow per task, from where it starts to where it truly ends. These files are the
single source of truth for the academy site (`src/academy/`), published to GitHub Pages by
`.github/workflows/academy.yml`. Nothing in the site is hand-copied: the build parses these files.

| File | Learning path | Flow ids |
| --- | --- | --- |
| [players.md](players.md) | Players — joining, the member code, booking courts, partners, minutes, results | `PLY-nn` |
| [admins.md](admins.md) | Administrators — members and groups, packages and money, schedules and courts, boards and doors, reports | `ADM-nn` |

**Read from the code, not from the other docs.** On-screen labels are quoted word for word from
`src/frontend/src`; a label that could not be settled from code says *not verified from code*.
When a screen, a label, a refusal or an endpoint changes, its flow changes in the same change.

## The shape of a file

```
# <Path title>

<One paragraph: who this path is for and what they will be able to do at the end.>

## <Section title>

<Optional one-line lede for the section.>

### PLY-01 <Flow title, imperative, sentence case>
- **Who:** <the role>
- **Starts at:** <the screen and its address, e.g. "Sign in (`/login`)">
- **Needs:** <what must already be true, or "nothing">
- **Level:** Foundation | Core | Advanced
- **Learn first:** <comma-separated flow ids, or "none">
- **What you learn:** <the one idea the flow teaches, one sentence>
- **Screen:** `<shot key>` (optional — the captured picture shown beside the steps)
- **Steps:**
  1. <what the person does and what the app then shows; on-screen words in **"bold quotes"**>
  2. …
- **You know it worked when:** <what on screen confirms it>
- **Variations and refusals:**
  - <every other branch: validation, refusals, empty states, limits>
- **Where:** <screen files and endpoints behind it>
```

Rules the parser enforces (`src/academy/tools/parse-flows.ts`): every flow has an id unique across
both files, a title, a level, at least one step, "What you learn" and "You know it worked when";
every "Learn first" id exists; every "Screen" key is one the capture knows
(`src/frontend/academy-shots/shots.ts`). A flow's order inside its file is its order in the path.

## Screen keys

The pictures are captured, never drawn: `make academy-shots` drives the real frontend build in
Chromium against the API answered from fixtures (the same mechanism as `src/frontend/e2e`), on a
phone for player screens and a laptop for admin screens, and writes `src/academy/public/shots/`.
The list of keys lives in `src/frontend/academy-shots/shots.ts`.
