# HUSH: The Last House

A browser-based, top-down multiplayer psychological horror game. One killer
enters a closed location through an unpredictable door or window. Up to five
survivors have already chosen where to breathe. Six locations are playable:
the original residence, a school, an office floor, a big-box store, a clinic,
and a hotel.

The killer gets sounds and rooms, never body coordinates. Survivors lose the
map, the killer's position, and every other player's position as soon as they
commit. The house fills the silence with distractions that are not always what
they seem.

## Run it

Requires Node 20+ and [Bun](https://bun.sh/).

```bash
bun install
bun run dev
```

Open <http://localhost:4321>. The server listens on `0.0.0.0`, so another
machine on the LAN can join with the four-letter house code.

Production:

```bash
bun run build
bun run start
```

`bun run start` serves `dist/client` and the WebSocket endpoint from the same
process.

## Report a Bug

The menu, lobby, and pause menu all open a report form. A submission becomes a
GitHub issue in `AlexanderDev2004/hush-last-house` and can include up to four
images or clips, up to 10 MB each.

The server needs the [GitHub CLI](https://cli.github.com/) (`gh` 2.99 or newer)
to create the issue. Authenticate it with `gh auth login` or give the server a
`GH_TOKEN`/`GITHUB_TOKEN` with `repo` scope. Optional environment overrides:

| Variable | Meaning |
|---|---|
| `GH_CLI_PATH` | Path to `gh` when it is not on the server's `PATH` |
| `REPORT_REPO` | Target repository, default `AlexanderDev2004/hush-last-house` |

GitHub has no public REST endpoint for issue attachments, so the server uses
`gh issue create --attach`. Credentials stay on the server; the browser never
receives a token. Reports are rate-limited to one per IP every 20 seconds.

## CI/CD and version

GitHub Actions runs typecheck, tests, and the production build for every push
and pull request. On `master`, the delivery job also produces a versioned
`hush-v*.tar.gz` bundle and its SHA-256 file as a workflow artifact. The bundle
contains the built client, source, scripts, and dependencies manifest; it is
ready for a host, but the repository does not assume a hosting provider.

The build version is derived from the package version and the short commit
SHA, using `GITHUB_SHA` in Actions and local Git otherwise. It is injected into
the client build and shown in the top-right corner. Print it with:

```bash
bun run version:print
```

The game still requires its Node/WebSocket server in production; it is not a
static-only deployment.

## The game

- **Preparation (75–105s):** survivors explore the location, open doors, use
  passages, and choose a hiding place. `E` hides, `E` again leaves, `R` locks in.
  The timer commits everyone who is still moving. Larger maps receive more
  preparation time.
- **Hunt (210–300s):** the killer enters through a dynamically chosen door or
  window. Survivors are isolated inside their hiding places and must read
  muffled sound, vibration, breathing, and a narrow slit of light. The killer
  checks furniture, chooses between a normal and a thorough search, and follows
  sound cues before the clock runs out. Larger maps receive more hunt time so the
  route is not the only difficulty.
- **Results:** survivors win if at least one is alive at dawn. The result screen
  reports who was found, how long they survived, how many searches they evaded,
  and how much noise they made.

### Controls

| Key | Action |
|---|---|
| `WASD` / arrows | Move |
| `Shift` | Sprint |
| `E` | Hide / leave a hiding place / open a door / search a hiding place |
| `R` | Survivor: lock in. Killer: thorough search |
| `Space` | Hold your breath while hidden |
| `F` | Survivor: one-use hiding-place decoy. Killer: one-use quick check (hunt only) |
| `Q` | Killer only: listen (slower movement, clearer sound information) |
| `M` | Floor plan (survivors before committing; killer while hunting) |
| `Esc` | Pause menu |

There is no voice chat. That is intentional: the game is about interpreting
what you cannot see.

## What is implemented

- Six selectable locations, each with its own room graph, hiding places,
  entrances, and preparation/hunt clock. The host chooses the place in the lobby;
  practice lets the player choose it before entering. **Enter Alone defaults to
  a random location**; the practice selector can still pin a specific map.
- Authoritative 30 Hz server with 15 Hz role-filtered snapshots.
- Private lobbies by four-letter code, host controls, bots, explicit
  **Ready / Not Ready** status, a randomly chosen Killer, ten named cosmetic
  palettes, eight accessories, practice as either role, rematch, reconnect
  (including same-tab reload resume).
- Server-side collision, door state, hiding commitment, search timing,
  eliminations, timers, results, and win conditions.
- In-game bug and feature reporting from the menu, lobby, or pause menu. The
  server validates the report, saves temporary attachments, and creates a
  GitHub issue through `gh issue create --attach`.
- Role-based information isolation: no killer coordinates for survivors after
  hiding; no survivor coordinates or player list for the killer during the hunt.
  Sound messages carry a room, gain, pan, muffle, and a quantised bearing, not a
  source position.
- 18 data-driven distraction events with weights, cooldowns, room tags, chain
  rules, fairness checks, and visual/sound consequences.
- Each hiding place has one breath-costed decoy action. The server chooses a
  different room as the sound source, so the killer gets a false lead without
  receiving the survivor's hiding coordinates.
- Each hiding place also has one killer quick check. A check is faster than a
  full search and can expose an unheld breath, but it never eliminates; a calm
  survivor can hold through it, and the killer must search to finish the job.
- The killer can choose a normal quick search or a slower thorough search. A
  thorough search tests the breath at its midpoint, so a survivor who starts
  holding only near the end is found before the final resolve.
- Surviving a search opens a 3.5-second recovery window. If the survivor
  releases breath, it refills at 36/s instead of the normal 19/s; holding through
  the window spends the opportunity without recovering. A private relieved
  inhale cue plays only for that survivor when the window opens.
- The shared `E` action resolves the nearest valid door or hiding spot. A door
  wins inside its threshold and on ties, so a doorway remains usable when a
  hiding spot is close to it.
- A shared weather cycle drives rain and wind intensity for both the audio beds
  and the exterior rain rendering. Lightning briefly lifts the darkness mask
  and exposes the house with a cold flicker; strikes arrive more often as rain
  becomes heavy.
- Procedural WebAudio: positional pan, attenuation, closed-door and room
  occlusion, convolution reverb, rain, thunder, heartbeat, breathing, footsteps,
  phones, pipes, music box, and event sounds. Continuous wind, randomized
  distant-door and floor-creak beds, and a Settings sound-check panel for eight
  effects, including the private recovery breath.
- Canvas 2D locations, dynamic flashlight/room lighting, rain, dust, lightning,
  character animation, hiding-view slits, minimaps, and responsive HUD.
- A top-right build stamp derived from the package version and commit SHA, with
  GitHub Actions CI plus a versioned delivery artifact on `master`.
- An opt-in WebGL2 GLSL post-process pass over the finished Canvas frame:
  wet-lens rain distortion, cold edge aberration, lightning bloom, and fine
  animated grain. It is capped at CSS resolution on high-DPI displays and is
  off by default; enable **Atmospheric shader** in Settings. The existing CSS
  grain remains as the fallback when WebGL2 is unavailable.

## Locations and clocks

| Location | Rooms | Hide | Hunt | Practice |
|---|---:|---:|---:|---:|
| The Last House | 27 | 1:15 | 3:30 | 0:45 / 3:00 |
| Briarwood School | 23 | 1:45 | 5:00 | 0:55 / 3:40 |
| Meridian Offices | 13 | 1:30 | 4:20 | 0:50 / 3:15 |
| Halcyon Retail | 13 | 1:25 | 4:05 | 0:48 / 3:05 |
| St. Orla Clinic | 17 | 1:30 | 4:15 | 0:50 / 3:15 |
| The Calder Hotel | 19 | 1:45 | 5:00 | 0:55 / 3:40 |

The longer clocks are a playability adjustment for larger footprints, not a
change to movement or search-interaction speed.

## Project map

```
src/shared/     map registry, five generated plans, geometry, collision, protocol, shared types
src/server/     HTTP + WebSocket host, room state machine, sound, events, nav
src/client/     Canvas renderer, procedural art/audio, UI, input, net client
tests/          map integrity, all-map reachability, sound propagation, events, room flow, bots
```

The required design and engineering records are at the project root:

- [PROJECT_STATUS.md](PROJECT_STATUS.md)
- [GAME_DESIGN.md](GAME_DESIGN.md)
- [TECHNICAL_DESIGN.md](TECHNICAL_DESIGN.md)
- [LEVEL_DESIGN.md](LEVEL_DESIGN.md)
- [ARCHITECTURE.md](ARCHITECTURE.md)
- [ROADMAP.md](ROADMAP.md)
- [CHANGELOG.md](CHANGELOG.md)
- [TESTING.md](TESTING.md)

## Commands

```bash
bun run dev        # Vite middleware + WebSocket server on :4321
bun run build      # static client in dist/client
bun run start      # production server on :4321
bun run test       # Vitest suite
bun run typecheck  # tsc --noEmit
bun run version:print  # v<package>+<short commit SHA>
```

## Honest limitations

- No public matchmaking queue; multiplayer is private-code only. A host creates
  a house and shares its four-letter code.
- Windows are break-in entry points for the killer, not two-way traversal
  routes. All normal movement between rooms is through doors, openings, or the
  bookcase passage.
- Bots are deliberately simple: A* patrol, sound investigation, and nearest-spot
  searches. They are practice partners, not a substitute for people.
- Audio is procedurally mixed in the browser, not a mastered soundtrack. It is
  best with headphones and a browser that has received a user gesture.
- Desktop-first. The layout adapts, but there are no touch controls.
- Server authority prevents outcome tampering, but a modified client can still
  automate input. There is no kernel-level anti-cheat, and the client is served
  over whatever TLS termination the deployment provides.
- The UI has not been audited against WCAG; reduced-motion and full keyboard
  navigation beyond the game controls remain future work.

## Attribution

Original code, map geometry, art, audio synthesis, and writing. The room
programmes were inspired by the supplied architectural floor plans; no
floor-plan image or other copyrighted asset is shipped or drawn as a background.
