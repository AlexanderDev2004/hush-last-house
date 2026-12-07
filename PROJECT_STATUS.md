# PROJECT STATUS

**Last updated:** 2026-12-07

**State:** Multi-map first playable with hiding decoys, killer checks, search variants, breath recovery, an in-game GitHub report form, an opt-in WebGL2/GLSL post-process pass, CI/CD, and a commit-stamped version; local checks passing

**Maps:** The Last House (27 rooms, 32 spots, 11 entrances), Briarwood School
(23 rooms, 45 spots, 10 entrances), Meridian Offices (13/25/9), Halcyon Retail
(13/25/8), St. Orla Clinic (17/33/9), The Calder Hotel (19/37/10)  
**Players:** 1 killer + up to 5 survivors; practice fills empty roles with 4 bots  
**Clocks:** each map owns preparation/hunt timers; larger maps receive longer
hide and search budgets (75–105s preparation, 210–300s hunt)

## What works

- Private house creation and four-letter-code join.
- Host map selection in the lobby, a practice map selector, and six playable
  locations: The Last House, Briarwood School, Meridian Offices, Halcyon Retail,
  St. Orla Clinic, and The Calder Hotel.
- **Enter Alone** defaults to a random location; the practice selector can pin
  a specific map for rehearsal.
- Hiding-place decoys: each spot has one one-use, breath-costed action that makes
  a spot-appropriate sound in a different server-selected room, giving the killer
  a false lead without revealing the hiding position.
- Killer quick checks: each spot has one one-use, non-lethal probe. It can expose
  an unheld breath but a calm survivor can hold through it; only a full search
  eliminates. The survivor sees a distinct check progress cue.
- Search variants: `E` is the faster normal search; `R` is the slower thorough
  search, which tests breath at its midpoint and again at the end. The survivor
  sees a distinct thorough search panel.
- Post-search breath recovery: surviving a full search opens a 3.5-second window
  where releasing breath refills at 36/s instead of 19/s. Holding through the
  window spends it without recovery. A private relieved-inhale cue plays for the
  survivor when the window opens; the killer receives no copy.
- Per-location preparation and hunt clocks; larger layouts receive more time.
- Host controls, explicit **Ready / Not Ready** status, random Killer
  assignment, bots, ten named survivor palettes, and eight procedural
  accessories.
- In-game **Report a Bug** from the main menu, lobby, or pause menu. Bug reports
  and feature requests become GitHub issues through a server-side
  `gh issue create --attach` call; up to four screenshots or clips can accompany
  a report, with no token exposed to the browser.
- Practice as survivor (bot killer and three bot survivors) and as killer
  (four bot survivors).
- Preparation, hiding, commitment, automatic hiding at timeout, killer entry
  through doors or windows, hunting, results, rematch, and return to lobby.
- Authoritative collision, doors, secret passage, search timing, breath, nerve,
  stamina, forced gasps, eliminations, and win conditions.
- Shared `E` resolves the nearer hiding spot or door, with the door winning at
  its threshold and on an exact tie, so a spot beside a doorway cannot block it.
- Role-filtered snapshots. A hidden survivor receives no map, doors, other
  players, or killer position. The killer receives no player list during the
  hunt, no survivor coordinates, and no global visual event markers.
- Sound propagation through the room graph with door states, distance falloff,
  pan, muffle, and quantised direction. Sound messages never include a source
  position.
- Eighteen distraction events with cooldowns, room eligibility, fairness scoring,
  chained follow-ups, sound, and visual consequences.
- A shared weather cycle with drifting rain/wind intensity, thunder spikes, and
  matching audio and exterior rendering. Lightning briefly lifts the darkness
  mask and exposes the house with a cold flicker. Heavy rain shortens the gap
  between strikes.
- Procedural Canvas art, lighting, rain, dust, lightning, hiding slits, minimap,
  and procedural WebAudio with continuous wind, distant doors, floor creaks, and
  a Settings sound-check panel including the private recovery breath.
- Opt-in WebGL2/GLSL post-processing over the finished Canvas frame: wet-glass
  rain refraction, a restrained cold grade, edge aberration, lightning bloom,
  and animated grain. It is off by default, capped at CSS resolution on high-DPI
  displays, and enabled with **Atmospheric shader**; WebGL2-less browsers fall
  back to the CSS grain layer.
- GitHub Actions CI runs typecheck, tests, and the production build. On `master`,
  a delivery job packages a versioned `hush-v*.tar.gz` bundle and checksum.
- The package version plus short commit SHA is injected at build time and shown
  in the top-right corner across the menu and game HUD.
- Reconnect with a token, including same-tab reload resume, host restoration,
  lobby seat retention, and stale-socket protection.
- Responsive menu, lobby, HUD, pause, settings, how-to, results, and spectator
  state.

## Verified

- `bun run typecheck`: passing.
- `bun run test`: 49 tests passing across 13 files, including all-map
  id/reference, reachability, spawn, entry, hiding-approach, map clock,
  map-specific search, hiding-place decoy, killer quick-check, search-variant,
  breath-recovery, private recovery-cue, door/spot threshold, cosmetic catalog,
  and report payload contracts.
- `bun run build`: passing; client emitted to `dist/client`.
- Browser practice flows for survivor and killer on the original map; no page or
  console errors in those runs.
- Browser verified all six locations in practice: each reported the selected
  `mapId`, its own preparation clock, its own room/spot count, and a painted
  world of the correct dimensions with no console errors.
- Browser verified host lobby selection of The Calder Hotel, its 1:45/5:00
  clock, and that the selection reached the server and renderer; verified a
  clinic killer hunt with its 4:15 clock and minimap.
- Browser verified **Enter Alone** opened with Random location selected and
  landed on three different maps across three fresh sessions; a pinned School
  selection still started School. No console or page errors.
- Browser verified a hidden survivor's one-use decoy: the button appeared in the
  hunt, changed to SPENT after use, showed the action notice, and produced a
  sound cue with no console or page errors.
- Browser verified the killer's one-use check prompt, check progress, checked
  marker, and a non-lethal result followed by a full search. No console or page
  errors.
- Browser verified the thorough search panel, midpoint pressure, final search
  resolution, and prompt copy in a two-client match; no console or page errors.
- Browser verified the Bedroom Wardrobe/foyer overlap as killer: at door range
  the prompt showed `E close door`, pressing E toggled the door, and no search
  started; no console or page errors.
- Browser verified the Laundry Cupboard/back-hall overlap as killer: the door
  prompt closed the door, the cupboard prompt started a search, and at the
  closed door's 22-unit collision threshold the prompt changed back to
  `E open door` and E reopened it. No console or page errors.
- Browser verified all ten palette swatches and eight accessory chips. Each new
  accessory rendered in the lobby preview, and headphones rendered on a
  survivor body in a live two-client preparation phase. No console or page
  errors.
- Browser measured the lobby at 1897×884 and 1366×768: its scroll height equals
  the viewport, the full readiness stack is visible, and no scrollbar is shown.
  The compact layout also fits at 1440×1000 and 1440×1080.
- Browser verified the lobby has no killer-preference toggle, the note says the
  Killer is chosen randomly, and **Not Ready** changes to green **Ready** after
  clicking. Bots show **Ready**, and the two-line status fits at 1366×768.
- Browser started a two-client match: roles were exactly one killer and one
  survivor, with no console or page errors.
- Browser verified the post-search recovery panel, release-to-refill behavior,
  and the holding-through-recovery case in a live match; no console or page errors.
- Browser verified the Settings sound check now exposes eight effects, including
  Recovery breath; its preview ran with the AudioContext in the running state and
  no console or page errors.
- Results screen, hiding view, lobby customization, map, prep, hunt, and
  listening HUD inspected visually.
- Two independent browser contexts completed a public lobby join. Invalid-code
  join failed without entering a house; host controls and guest restrictions
  were correct; roles split one killer/one survivor.
- Two automated browser clients completed a full public match to results:
  hide/commit, hunt, a killer search, elimination, results on both clients, and
  rematch into preparation. No console or page errors.
- In the live hunt, the hidden survivor snapshot had zero players, doors, and
  spots. The killer snapshot had no players. The captured sound payload carried
  a room, gain, pan, muffle, and bearing with no source coordinates.
- A practice prep session reported shared rain/wind values; after nineteen
  seconds both had changed, and the client’s smoothed rain intensity and audio
  rain gain followed them with no console errors.
- Production build served `/`, the hashed JS asset, `/favicon.svg`, and `/ws`;
  creating a house on the production port succeeded.
- Browser verified the report form at desktop and 390×844: attachment preview,
  validation, error state with a missing `GH_CLI_PATH`, and a successful real
  endpoint run against a stub CLI that recorded the issue-create arguments,
  temporary body, and attachment. The UI showed only the success confirmation;
  no layout overflow or page errors were observed.
- Browser verified the WebGL2 GLSL post-process at 1440×900: a fresh session
  started with the shader off, `#post` hidden, and CSS grain visible; enabling
  **Atmospheric shader** started the live context with `gl.getError() === 0`.
  Film grain toggled the shader uniform, and turning the shader back off restored
  the CSS fallback. At device scale factor 2 the game canvas stayed 2880×1800
  while `#post` capped at 1440×900. Chrome with WebGL disabled hid `#post`,
  reported the shader inactive, and restored the CSS grain fallback with no page
  errors. The opt-in pass is tuned to a barely visible atmospheric grade; menu
  and practice comparison captures are in `.amp/in/artifacts/116-*` through
  `119-*`, with the default/Settings states in `120-*` through `122-*`.
- `bun run version:print` returned `v1.9.0+3617171`; a synthetic `GITHUB_SHA`
  produced the expected commit-derived value. The production bundle contained
  that version, and browser checks found it in the menu, game HUD, and 390×844
  layout without overlapping the Pause control. Captures `123-*` through
  `125-*`.
- `.github/workflows/ci-cd.yml` parsed with `verify` and `deliver` jobs. The
  workflow has not run locally; it needs a push to execute on GitHub. The local
  release tarball command produced the expected versioned bundle contents.
- A lobby reload restored the same player id, code, and host seat. An
  intentional leave cleared the resume token, and a subsequent reload stayed on
  the menu. A practice survivor reload during preparation restored the same
  hidden spot and phase.

## Not yet verified at the time of this snapshot

- A real human-to-human social match; the automated two-client result path is
  now covered.
- Live GitHub issue creation through `gh` with a real attachment; the server
  error path and the browser success state were tested without creating an
  external issue.
- Audio in a real browser with output; headless screenshots cannot confirm
  loudness or mix.
- Long soak or load testing beyond the bot match and short manual sessions.

## Known gaps and intentional omissions

- No public matchmaking queue. Houses are private codes.
- Windows are one-way killer entrances, not traversal routes. The mansion's
  normal traversal graph is doors, archways, and the bookcase passage.
- Bots are simple practice partners, not human-equivalent opponents.
- No voice chat, emotes, or text chat. Information isolation is the point.
- Desktop keyboard and mouse only; no touch controls.
- No account system, persistence, ranks, or moderation tooling.
- No formal WCAG audit, reduced-motion mode, or remappable controls.
- The report form needs `gh` 2.99+ and `GH_TOKEN`/`GITHUB_TOKEN` (or an
  authenticated CLI session) on the server. Without it, the form reports a
  configuration error instead of creating an issue.
- The CI/CD delivery job stops at a versioned artifact because the repository
  has no hosting target or deployment credentials. A static host cannot run the
  WebSocket server.
- The server must be deployed behind TLS for a public `wss://` deployment; TLS is
  not terminated inside the Node process.

## Next best actions

1. Playtest a full 3–5 human match through results, including rematch, a killed
   spectator, and host migration. The mechanics and privacy path are verified;
   the social experience is not.
2. Do a headphone mix pass for ambience, muffle, heartbeat, and thunder, and
   check for clipping when events overlap.
3. Profile the renderer and the GLSL post-process at 1080p/DPR 2 and cap DPR or
   particles if needed, especially on the school and hotel maps.
4. Choose a hosting target and add its deployment step to the CI/CD workflow;
   the current delivery job stops at a versioned artifact.
5. Playtest the new map clocks with real groups; tune per-location preparation
   and hunt lengths before adding more locations or roles.
