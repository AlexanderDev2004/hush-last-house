# TECHNICAL DESIGN

## Stack

| Concern | Choice | Reason |
|---|---|---|
| Language | TypeScript, strict, ES2022 | One language across shared, server, and client |
| Runtime | Node 20+ via `tsx` | Direct TypeScript execution, no separate server build |
| HTTP + WS | Node `http` + `ws` | One process serves Vite in development and static files in production |
| Client | Canvas 2D + WebAudio | Deterministic, asset-free visuals and sound |
| Bundler | Vite 6 | Dev middleware and production asset build |
| Tests | Vitest | Fast pure-module and room simulation tests |
| Package manager | Bun | Workspace standard; one committed lockfile |

Vite runs in middleware mode with HMR disabled, so the game has exactly one
WebSocket origin and one process in development. In production the same HTTP
server serves `dist/client` and accepts upgrades at `/ws`.

## Process and loop

```
Browser ── HTTP ──> Node http server ──> Vite middleware (dev)
                                  └────> static files (prod)

Browser ── WS /ws ──> session ──> GameRoom.handleMessage
                                      │
                                      ├─ 30 Hz tick: movement, doors, search,
                                      │  breath, events, phase transitions
                                      └─ 15 Hz snapshots, per player
```

## Render loop and GLSL post-process

The scene still renders into a Canvas 2D `#game` surface. A separate WebGL2
canvas, `#post`, sits directly above it with `pointer-events: none`, so the HUD,
screens, map, modals, and input remain DOM-driven and independent of the shader.
`src/client/shader.ts` owns the pass:

- A full-screen GLSL ES 3.00 program samples the finished game canvas as a
  texture. It applies a small lens curve, wind-driven wet-glass noise and rain
  refraction, radial red/blue edge separation, a restrained cold shadow grade,
  a lightning-driven cold bloom, and animated grain.
- Uniforms are `uScene`, `uResolution`, `uTime`, `uRain`, `uWind`, `uLightning`,
  and `uGrain`. `Renderer.render` feeds the smoothed weather values and lightning
  decay after drawing the 2D frame.
- The post canvas redraws every frame and is capped at CSS resolution on
  high-DPI displays, so its upload and fragment cost stay stable while the DOM
  HUD remains native. If WebGL2 is unavailable or shader compilation fails,
  `#post` is hidden and the scene continues on Canvas 2D.
- The **Atmospheric shader** setting is opt-in and off by default; enabling it
  shows the post pass, while leaving it off keeps the Canvas path and CSS grain.
  The Film grain setting sets `uGrain` to 0/1 and hides the CSS grain layer while
  the shader is active. With the shader off or unavailable, the CSS grain layer
  remains the visual fallback.

## Build version and delivery

`scripts/version.ts` derives the displayed version from the package version plus
the short commit SHA. GitHub Actions supplies `GITHUB_SHA`; local builds use
`git rev-parse --short=7 HEAD`, with `dev` as the no-repository fallback. Vite
defines `__APP_VERSION__` at build time, and the top-right `#build-version` stamp
reads it in the client.

`.github/workflows/ci-cd.yml` runs typecheck, tests, and the production build on
pushes and pull requests. On `master`, its delivery job builds the same commit
and uploads `hush-v<package>+<sha>.tar.gz` plus a SHA-256 file as a workflow
artifact. The repository has no hosting target, so the workflow stops at a
deployable bundle rather than claiming a deployment. The server must run as a
Node/WebSocket process; a static host alone cannot run multiplayer.

## Report intake

The Report a Bug form posts JSON to `/api/report`, on both the Vite middleware
server and the production static server. `src/server/reports.ts` owns the whole
path:

1. Reject non-POST requests and enforce a 20-second per-IP cooldown.
2. Read at most 30 MB of JSON and validate `kind`, subject (120 characters),
   details (8,000 characters), and up to four image/video attachments. Each file
   is at most 10 MB and all files together at most 20 MB.
3. Convert base64 data URLs to a temporary directory, write a Markdown body file,
   then run `gh issue create --repo <REPORT_REPO> --title <title> --body-file
   <body> --attach <file>...`. `GH_CLI_PATH` can point at a non-PATH `gh`.
4. Parse the issue URL from stdout, remove the temporary directory, and return
   `201 { ok: true, url }`. Missing or unauthenticated `gh` returns a configuration
   error instead of exposing GitHub credentials to the browser.

The default repository is `AlexanderDev2004/hush-last-house`. `GH_TOKEN` or
`GITHUB_TOKEN` is inherited by `gh`; a production host can use either that or an
authenticated CLI session. The endpoint never accepts a token from the client.

Shared constants live in `src/shared/protocol.ts`:

- Tick: 30 Hz.
- Snapshot: 15 Hz.
- Results display: 18s.
- Maximum players: 6. Practice: 5 (one human, four bots).
- Survivor walk/sprint: 158/232. Killer walk/sprint: 170/214.
- Listening speed multiplier: 0.52.
- Breath: 27/s while holding, 19/s normal recovery, 36/s for 3.5s after a
  survived full search while not holding.

Preparation and hunt clocks are **per map**. `MapDefinition.timings` owns
`prepSeconds`, `huntSeconds`, `practicePrepSeconds`, and
`practiceHuntSeconds`. The residence keeps 75/210 and 45/180. The larger school
and hotel use 105/300 and 55/220; the office, retail, and clinic sit between.
`GameRoom.startMatch` and the prep-to-hunt transition both read the same map
object, so a match cannot start with one clock and tick with another.

## Multi-map architecture

`src/shared/maps.ts` is the registry. It exposes `MAPS`, `MAP_LIST`,
`DEFAULT_MAP_ID`, `getMap`, `isMapId`, and `randomMapId`. Six definitions
implement `MapDefinition`:

- `residence` is assembled from the original `src/shared/map.ts` arrays.
- `school`, `office`, `retail`, `clinic`, and `hotel` are authored in
  `src/shared/maps/` through the small building kit in `maps/build.ts`.
- The builder derives walls, windows, doors, exterior entries, lights, spawns,
  furniture, and hiding places from room rectangles and room kits.
- Every hiding spot receives an approach point. The all-map test walks the
  navigation graph from the spawn to every room, entry, and approach.

The active map is chosen in the lobby (`selectMap` client message, host only)
or when entering practice (`enter.mapId`). `GameRoom` stores the selected
definition and builds a cached `MapGeometry` and `NavGrid` from it. Snapshots
carry `mapId`; clients resolve the same definition from the shared registry and
repaint the world, camera bounds, minimap, light list, door list, and spot list.
No map identity or layout is inferred from coordinates.

`setInterval` uses a clamped `dt` of at most 0.1s so a stalled process cannot
teleport bodies through walls.

## Room state machine

`GameRoom` owns the authoritative state:

- Phase: `lobby` → `prep` → `hunt` → `results` → `lobby`.
- Players and their role, body, input, vitals, hiding spot, commitment, alive
  state, score counters, connection state, and cosmetics.
- Doors, hiding-spot disturbance/search counters, active events, cooldowns,
  weather targets/intensities, entry choice, timers, and results.

Only the host can start, add bots, or remove bots. Start is rejected until there
are at least two players. Roles are assigned server-side:

1. In practice, the requested human role is honored.
2. In public matches, one connected human is chosen at random; if no human is
   available, a bot is chosen.
3. All remaining players are survivors.

Prep survivors spawn at the selected map's fixed spawn points. They can move
and interact only while the phase is `prep` and they are not hidden. `commit`
is accepted only for a hidden survivor. At the prep deadline, the server
auto-hides anyone still moving, using the nearest free spot on that map, then
commits everyone.

## Information replication

Snapshots are built per player by `snapshotFor(player)`:

- `players`: only nearby, visible survivors during prep. None for the killer
  during hunt. None for a hidden survivor. Dead survivors do not receive live
  positions.
- `doors`: omitted for hidden or dead survivors.
- `spots`: omitted for hidden/dead survivors; for the killer, only spots within
  640 units, with searched, disturbed, and checked flags.
- `events`: only events in the viewer's current room, and only events with a
  visual character. Sound-only events are never inserted into a snapshot.
- `weather`: shared rain and wind intensity in the 0–1 range. It is global
  atmosphere, contains no player information, and is safe to send to every role.
- `hiddenView`: the spot, sense line, slit facing, coarse killer presence,
  search state, and remaining post-search recovery seconds. Presence is capped
  at 360 units.
- `search`: the killer's own progress, or the progress of a normal/thorough
  search or quick check on the hidden survivor's spot. `kind` is `"search"`,
  `"thorough"`, or `"check"`.
- `hiddenView.action`: the one-use decoy available from the spot, its label,
  cost, and whether it has been spent. It contains no target room and no source
  position.
- `attune`: while the killer is listening, a bearing and intensity toward the
  nearest survivor with composure at or below 62 within 520 units.

Sound messages are constructed independently for every listener. They contain
`roomId`, `gain`, `pan`, `muffle`, a 16-sector `bearing`, `label`, and `source`.
They do not contain a source `x`/`y`. Jitter is applied server-side before
audibility and bearing are computed, so the client cannot subtract a known event
anchor to recover a body position. `forceAll` world cues (thunder, entry breaks,
and hiding-place decoys) retain their direction and room but receive a faint
gain floor so they cannot disappear into the mixer. The optional `onlyId`
audience restricts a cue to a single listener; it is used for the private
post-search recovery inhale.

### Hiding-place decoys

The hidden action is a one-shot server-side interaction:

1. The client sends `hiddenAction`; the server verifies the sender is alive,
   hidden, in the hunt, not currently being searched, has at least 20 breath,
   and that the spot's action is unspent.
2. The server picks a different, unoccupied room. It prefers adjacent rooms,
   avoids the killer's current room, and weights rooms 300–900 units from the
   killer. It never uses the spot's exact coordinates.
3. The survivor pays 20 breath, the spot is marked spent, and the server emits a
   spot-appropriate sound (`knock`, `thud`, `drawer`, `curtain`, `washer`, or
   `window_rattle`) at the room anchor with `source: "world"`.
4. The sound is delivered through the normal role-filtered channel. The killer
   gets a room and bearing; the hidden actor gets feedback without a target room
   in the action payload.

The per-spot flag is reset with the spot state each round. A bot killer still
uses the normal audible cue through the existing bot cue path; decoys are not
special-cased into an exact-position reveal.

### Hiding-place checks

A killer quick check shares the existing spot-action lifecycle but has a
different contract:

1. The client sends `spotCheck` with a spot id. The server accepts it only from
   the killer during the hunt, after the entry card, while not already acting,
   within 105 units, and for an unspent spot. A survivor or out-of-range check
   is ignored or answered with a warning notice.
2. The action takes `0.72 + spot.quality * 0.06` seconds. Moving away cancels it
   like a search; the check remains spent because it was already committed.
3. On completion, the server looks up the occupant. No occupant returns
   "Empty". An occupant who is holding breath with breath remaining gives
   nothing away. An occupant without held breath is exposed by a notice, but is
   not eliminated and does not gain a search-evasion count.
4. A check never sets `searched` and never rolls a death. A subsequent
   `searchStart` is required to resolve the hiding place. The result payload
   still contains no survivor position; the killer only receives the spot-local
   clue.

The spot's `checked` flag is reset with the rest of the spot state each round.
The hidden survivor receives a progress cue whose kind is `check`; the normal
search panel is reused with different copy and styling.

### Search variants

`searchStart` carries an optional `thorough` boolean. Both modes use the same
server-side commitment, range, cancel, and role checks:

| Mode | Duration | Midpoint breath test | Final resolve |
|---|---:|---|---|
| Normal (`E`) | `1.35 + quality * 0.28` | no | yes |
| Thorough (`R`) | `2.1 + quality * 0.4` | yes | yes |

A thorough search sets `midpointChecked` once elapsed time crosses 50% of its
duration. At that point, the server finds the spot occupant and finishes the
search immediately unless the occupant is still holding breath with breath left.
The survivor receives a warning notice at the midpoint if they are still hidden.
The final resolve then uses the existing search rules. The old fast search is
unchanged, so the two modes form a timing tradeoff rather than a replacement.

Both modes increment the spot's `searchedCount`. The snapshot carries the mode
in `SearchView.kind`, never a survivor position. The hidden survivor sees the
thorough panel with stronger copy and styling.

### Post-search breath recovery

`PlayerState.recoverUntil` is set to `now + SEARCH_RECOVERY_SECONDS` only when a
normal or thorough search ends with the occupant alive and holding breath. A
quick check does not open the window, and an empty search does not affect any
survivor.

While `recoverUntil > now` and the survivor is not holding, `tickHiddenSurvivors`
uses `SEARCH_RECOVERY_REGEN` instead of the normal `BREATH_REGEN`. Holding keeps
the ordinary drain, so the window can expire unused. The server exposes the
remaining seconds as `HiddenView.recoverySeconds`; it contains no position or
killer information. The client renders the countdown and a breath-recovery panel,
and the normal prompt changes to “release Space to recover” while holding. When
the window opens, the server emits a `recovery` sound with `onlyId` set to the
occupant; the `audio` cue is a quiet relieved inhale, and the killer receives no
copy of that message.

The field resets at match start, the hunt transition, and return to lobby, and
does not survive a rematch. A subsequent search can start during the window; the
search's own drain takes precedence and a new successful evasion resets the
window.

## Movement and collision

`src/shared/geometry.ts` derives building walls from the union of room edges and
subtracts door/opening intervals. The default exports remain the residence for
backwards-compatible tests; `getMapGeometry(map)` returns a cached geometry view
for any active map. This guarantees that walls line up with each map's floors and
that every room is sealed except at a real opening.

`chooseNearbyInteraction` resolves the shared `E` action across hiding spots and
doors. It applies the role's spot/door ranges, gives a door priority within 28
units (where collision can leave the player closer to an overlapping spot),
otherwise selects the physically nearer target, and lets the door win an exact
tie. This prevents a hiding spot placed near a doorway from making the door
unreachable.

- Walls and solid furniture become static AABBs per map.
- Doors become dynamic AABBs while closed.
- Players are circles of radius 14.
- `moveCircleAgainst`/`MapGeometry.moveCircle` substeps by `r * 0.8`, resolves each
  rect twice, and clamps to that map's bounds. Substeps prevent tunnelling
  through walls at sprint speed.
- `PLAYER_R` is imported from the shared protocol; geometry exports a separate
  player-radius constant for map tests.
- The server is the only mover. The client interpolates toward the latest
  authoritative position and snaps on large errors, respawns, hiding, death, or
  results; its local prediction uses the same map geometry.

## Navigation and bots

`src/server/nav.ts` builds a 16-unit A* grid from a map's static solids. The grid
is sized from that map's bounds rather than a fixed mansion rectangle. Because a
grid cell can miss a narrow door lane, it carves walkable lanes through every
door and arch while still respecting furniture. Paths are 8-directional with
corner cutting disabled. `getNav(map)` caches the grid per map.

Bots are intentionally shallow:

- Survivor prep: wait a few seconds, choose a free spot with quality preference,
  navigate, hide, commit.
- Survivor hunt: remain hidden, hold breath when a search or check starts,
  release after it ends.
- Killer: patrol rooms; investigate the last audible cue; at a spot, make one
  quick check before committing to a search, with a chance of using the thorough
  variant after the check; otherwise continue.

They exist to make practice and automated end-to-end tests possible, not to
simulate human deception.

## Sound propagation

`sound.ts` builds a graph from the active map's doors and computes a
multiplicative transmission factor through the best room path. Closed doors,
sliders, secret doors, and openings have different factors. The result is
combined with distance falloff:

\[
\text{gain} = \text{base} \times \min(1, \frac{1}{1 + (d/240)^{1.32}}) \times \text{transmission}
\]

Pan is computed from the listener's facing. Muffle rises as transmission falls.
Bots use the same audibility calculation to decide whether a cue is worth
investigating.

## Weather

`tickWeather` drifts two shared values, rain and wind, toward new targets every
9–21 seconds. Thunder spikes both targets and emits the thunder sound that
triggers the client's lightning exposure. The next strike interval comes from the
pure `thunderInterval` function: heavy rain 12–26s, moderate rain 24–42s, light
rain 45–70s. A newly heavy rain target pulls an already-scheduled strike forward
when it is more than 18 seconds away. The weather is replicated in every
snapshot; it carries no player information.

## Distraction director

Definitions and selection are pure functions in `src/server/events.ts`. The
runtime state (`src/server/events_runtime.ts`) holds active events, pulse
schedules, and ends. `GameRoom` owns cooldowns, chain scheduling, and spawning.

Selection:

- Reject events on cooldown, the immediately previous event, ineligible rooms,
  and sources within 150 units of the killer.
- Weight by tag match, distance band, occupied room (×0.42), and killer's current
  room (×0.35).
- Pick weighted-randomly; use world room centers as source anchors.
- Cap active events at two for selection, three for chained overrides.
- Schedule the next ambient event in 8–17 seconds.
- On end, spawn a chain in another eligible room if its chance rolls.

Visual effects are client-rendered by event id; the server does not send event
art. The event's room and source are used for sound and local visuals only.

## Client architecture

- `main.ts`: application state, snapshot interpolation, input actions, audio
  routing, scene transitions, and dev hooks.
- `net.ts`: WebSocket lifecycle, enter/create/join intents, pings, exponential
  reconnect, and message dispatch.
- `renderer.ts`: camera, world painting, lighting, lightning exposure, event
  effects, characters, cues, hiding view, and minimap.
- `art.ts`: the hand-painted residence buffer, a generated painter for the five
  new plans, furniture, windows, doors, and character preview. Both painters use
  the same procedural furniture vocabulary, never a static floor-plan image; the
  preview reads the shared palette catalog and mirrors the in-game accessories.
- `characters.ts`: procedural character poses and accessories.
- `audio.ts`: WebAudio graph and all synthesized sounds, including the continuous
  wind bed, rain, drone, distant doors, floor creaks, and settings previews.
- `ui.ts`: screens, lobby, HUD, hiding view, the one-use decoy control,
  check/thorough progress, post-search recovery, captions, results, settings,
  pause.
- `input.ts`: keyboard state and edge-triggered actions, including `F` for the
  survivor decoy or killer quick check and `R` for the killer thorough search.

The renderer receives no survivor positions it is not allowed to display; there
is no hidden spectator camera to leak.

## Networking and resilience

- Protocol version is 7 and is checked by `welcome`; the client receives a session token.
- Tokens map back to a player id and room code. The browser keeps the token in
  `sessionStorage` (per tab), so a reload can resume the same body; starting a
  new session or leaving clears it. The server reattaches the socket, restores
  the host if the seat was the last host, sends room/match/snapshot/results
  state, and refreshes the token's 180-second lifetime.
- Disconnected bodies remain in a live match for 45 seconds. A disconnected
  killer ends the match for survivors; a disconnected survivor is eliminated
  after that grace period. Lobby seats are also retained for 45 seconds so a
  reload does not lose the house; after that, the seat is purged.
- Empty human rooms are retained for 30 seconds for reconnect, then destroyed.
  More generally, an inactive room is destroyed after two minutes.
- Message size is capped at 16 KB. More than 150 messages per second are
  discarded. A 20-second ping loop terminates sockets that have not ponged for
  45 seconds.
- The client only reconnects when it has a token and has not manually left.
  Socket identity guards prevent an old socket's `onclose` from scheduling a
  reconnect after a new session starts, and prevent an old socket from detaching
  a body that has already reattached.
- Host authority is server-checked; the client cannot start, add bots, or
  remove bots by sending a message from a non-host.

## Validation rules

The server rejects or ignores:

- Inputs outside the current phase or role.
- Hiding on an occupied or out-of-range spot.
- Committing while not hidden or after prep.
- Searching or checking while not the killer, before entry, during intro, or
  while already acting.
- Search or check actions farther than 105 units from the spot.
- Starting a normal, thorough, or check action on an invalid spot id.
- Checking the same spot twice, or checking while not in the hunt.
- A forced thorough midpoint check is still subject to holding breath and breath
  remaining; it cannot be bypassed by a later client message.
- Recovery never applies to a dead survivor, a quick check, or an empty search;
  its rate is server-selected and cannot be requested by the client.
- Leaving a committed hiding place.
- Door use during the wrong phase or at an unreachable door.
- Character indices outside the palette range and accessories outside the
  allowed set.
- Oversized or malformed messages, and messages from a socket that has not
  entered a room.

## Testing seams

The pure modules (`map`, `geometry`, `sound`, `events`) are testable without a
browser. `GameRoom` accepts an injected send function and room options, which
lets tests simulate full matches, timers, role changes, searches, and results.
The client exposes a `?dev=1` harness for movement, auto-hide, and fake results;
it does not add server cheats.

## Deliberate technical debt

- The client is a single-page vanilla TypeScript application; there is no
  component framework. This is intentional for the first playable, but UI
  composition is verbose.
- Audio graph construction is per-sound; there is no pooling beyond the
  reusable noise buffer.
- The map is a static 2.5D painted buffer with separate dynamic lighting, not a
  tile engine.
- The Last House keeps a bespoke hand-painted decoration pass. The five new
  plans use a generated shell from their map definition; their room-by-room
  furniture is still authored through room kits. Adding a seventh map means
  adding a definition and a kit composition, not copying the server runtime.
- No public matchmaking service, database, or persistent identity.
