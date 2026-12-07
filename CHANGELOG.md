# CHANGELOG

All notable changes to HUSH are recorded here. This project is a local first
playable unless a commit and remote are explicitly provided.

## [1.9.0] — 2026-12-07

### Added

- GitHub Actions CI/CD. Pushes and pull requests run typecheck, tests, and the
  production build; `master` also produces a versioned `hush-v*.tar.gz` release
  bundle with a SHA-256 checksum.
- Build version derived from the package version and short commit SHA, shown in
  the top-right corner across the menu and game HUD. Local builds use Git;
  Actions use `GITHUB_SHA`.
- `bun run version:print` for inspecting the generated version.
- The delivery workflow stops at a deployable bundle because no hosting target
  is configured yet.

## [1.8.0] — 2026-12-07

### Added

- A WebGL2 GLSL ES 3.00 post-process pass over the finished Canvas 2D scene:
  wind-driven wet-glass rain refraction, a small lens curve, cold edge
  chromatic aberration, lightning bloom, and animated grain.
- The GLSL pass follows the shared rain, wind, and lightning values from the
  renderer. The Film grain setting controls the shader's grain uniform.
- Added an **Atmospheric shader** opt-in toggle, off by default. The post pass
  is capped at CSS resolution on high-DPI displays.
- Tuned the pass down to a barely visible atmospheric grade rather than a heavy
  filter.
- WebGL2 is optional: if the context is unavailable or compilation fails, the
  post canvas is hidden and the existing CSS grain remains as the fallback.

## [1.7.0] — 2026-12-06

### Added

- **Report a Bug** in the main menu, lobby, and pause menu. Players can send a
  bug report or feature request with a subject, details, and up to four
  screenshots or clips; the server creates a GitHub issue. The success state
  shows only a confirmation and **Send another report**, with no issue URL in
  the UI.
- `POST /api/report` validates report types, text limits, file extensions, and a
  20 MB total attachment cap, then invokes `gh issue create --attach` with
  temporary files. GitHub credentials stay server-side.
- `GH_CLI_PATH` and `REPORT_REPO` environment overrides. The server reports a
  clear configuration error when `gh` is unavailable or unauthenticated.
- Report payload tests and browser checks for the validation, error, and
  stub-CLI success paths.

## [1.6.0] — 2026-12-05

### Changed

- Public matches now choose the Killer randomly from the connected humans.
  Removed the "I will be the Killer" lobby toggle, the `preferKiller` client
  message, and the volunteer-preference fields from room views and players.

## [1.5.9] — 2026-12-05

### Added

- Lobby player cards now show an explicit **Ready** or **Not Ready** state. Bots
  count as ready.
- The ready toggle now reads **Not Ready** until clicked, then changes to
  **Ready — Waiting**, with an accessible pressed state.

## [1.5.8] — 2026-12-05

### Fixed

- The lobby no longer scrolls. A compact short-viewport layout fits the full
  player list, map, body, cosmetics, and action controls at 1897×884,
  1366×768, and common 1000/1080px viewports. The screen itself is
  non-scrollable, so the scrollbar cannot return on those layouts.

## [1.5.7] — 2026-12-05

### Added

- Ten named survivor palettes: Cedar, Sage, Mulberry, Slate, Wheat, Brick,
  Harbor, Oat, Pine, and Wine.
- Four new accessories: beanie, mask, headphones, and earrings, rendered in both
  the lobby preview and the in-game character.
- A shared accessory catalog used by server validation and bot cosmetics. The
  character preview now reads the same palette catalog as the game.
- A cosmetic-catalog regression test covering every accessory and the palette
  bounds.

## [1.5.6] — 2026-12-04

### Fixed

- Killer and survivor `E` interaction now resolves the nearer hiding spot or
  door, with a door winning at its threshold and on an exact tie. A hiding spot
  placed near a doorway can no longer intercept the door action, including when
  a closed door stops the player at its collision boundary.
- Added interaction-selection regression tests for the Bedroom Wardrobe/foyer,
  Laundry Cupboard/back-hall, and East Bedroom/bath overlaps.

## [1.5.5] — 2026-12-04

### Changed

- Pulled the private recovery cue just below its previous midpoint level.

## [1.5.4] — 2026-12-04

### Changed

- Raised the private recovery cue to a midpoint between the quiet body-cue mix
  and the earlier boosted version.

## [1.5.3] — 2026-12-04

### Changed

- Pulled the private recovery cue back below its pre-boost level so it sits
  under the rain bed and reads as a close body cue rather than a world sound.

## [1.5.2] — 2026-12-04

### Changed

- Raised the private recovery cue's server gain and synthesized inhale level so
  it is audible over the rain bed while remaining exclusive to the survivor.

## [1.5.1] — 2026-12-04

### Added

- The private recovery breath is available in the Settings sound-check panel.

## [1.5.0] — 2026-12-04

### Added

- A private recovery cue: when a survivor’s post-search recovery window opens,
  they hear a quiet relieved inhale while the killer receives no copy of it.
- The `recovery` sound effect and a privacy test covering the one-listener cue.

### Changed

- Protocol version is 7.

## [1.4.0] — 2026-12-04

### Added

- Survivor post-search recovery: after a normal or thorough search is survived,
  a 3.5-second window refills breath at 36/s instead of 19/s while the survivor
  releases Space. Keeping the breath held spends the window without recovering.
- A dedicated recovery panel with a countdown, and a distinct hidden prompt while
  holding through the window.
- Breath-recovery tests covering the accelerated refill and the holding case.

### Changed

- Protocol version is 6; hidden views carry `recoverySeconds`.

## [1.3.0] — 2026-12-04

### Added

- Killer search variants: `E` remains the faster normal search; `R` starts a
  slower thorough search that tests the survivor's breath at the midpoint and
  again at the final resolve.
- Distinct hidden-survivor thorough search panel and a heavier
  `search_thorough` sound cue.
- Search-variant tests for midpoint exposure and holding through both checks.

### Changed

- Protocol version is 5; `searchStart` accepts `thorough`, and `SearchView.kind`
  can be `"search"`, `"thorough"`, or `"check"`.

## [1.2.0] — 2026-12-04

### Added

- Killer quick checks: one non-lethal, one-use check per hiding place. `F`
  spends a short investigation window; an unheld breath reveals that someone is
  inside, while a held breath gives the killer nothing. A full search is still
  required to eliminate.
- Distinct survivor check-progress cue and killer checked-spot marker, plus
  bot-killer checks and a new `check` sound cue.
- Killer-check tests covering held breath, exposure without elimination, one-use
  state, and the follow-up search.

### Changed

- Protocol version is 4; spot views carry `checked`, and search/check progress
  carries a `kind`. `spotCheck` is a new client message.

## [1.1.0] — 2026-12-02

### Added

- Five new playable locations built from original room programmes: Briarwood
  School, Meridian Offices, Halcyon Retail, St. Orla Clinic, and The Calder
  Hotel.
- Shared map registry and `MapDefinition` contract. The active location is
  chosen by the host in the lobby or by the player before practice.
- **Enter Alone** defaults to a random location; a specific map can still be
  pinned in practice.
- One-use hiding-place decoys: knock the panel, kick the frame, rattle the
  cupboard, sweep the curtain, shift the shelves, tap the metal, start the
  machine, or rattle the window. Each costs 20 breath and emits a sound in a
  different room selected by the server.
- Per-map preparation and hunt clocks: the larger school and hotel receive more
  time, while the original residence keeps 75/210.
- Map-aware server geometry, navigation, sound transmission, spawning, entry
  selection, hiding/search checks, bot routing, and snapshots.
- Map-aware client camera bounds, world painting, minimap, lighting, doors,
  hiding spots, and practice/lobby selectors.
- All-map contract tests for ids, references, containment, reachability, and
  map-specific hiding/search.

### Changed

- Protocol version is 3; snapshots and room views carry `mapId`, and hidden
  snapshots carry the one-use decoy state.
- The original mansion is now the `residence` entry in the registry rather than
  the implicit only map.

### Fixed

- Corridor furniture can no longer seal adjacent door lanes in generated maps.
- Doors and hiding approaches are validated across every room, not just the
  residence.

## [1.0.0] — 2026-12-02

### Added

- Original top-down mansion, The Last House: 27 rooms, 35 doors/openings,
  19 windows, 15 light fixtures, 32 hiding places, and 11 killer entrances.
- Authoritative multiplayer server with lobby creation, four-letter-code join,
  host controls, bots, ready flags, killer preference, and practice roles.
- Preparation, hiding commitment, automatic hiding at timeout, killer entry,
  hunt, elimination, results, rematch, and return to lobby.
- Survivor isolation: hiding slit view, no map/doors/players, coarse killer
  presence, nearby-sound captions, breath/nerve loop, deterministic search
  evasion by holding breath.
- Killer investigation loop: sprint, listen with slowdown, attune bearing,
  search progress, door use, disturbed/searched spot evidence, and per-room event
  visibility.
- Direction-only sound messages with listener-specific gain, pan, muffle, and a
  16-sector bearing; no source coordinates on the wire.
- Shared dynamic weather: drifting rain/wind targets with thunder spikes,
  replicated in snapshots and used by both audio and exterior rain rendering.
  Thunder also drops the darkness mask for a cold, flickering lightning exposure
  that reveals the room and bodies.
- Rain-scaled lightning cadence: heavy rain schedules strikes roughly every
  12–26 seconds, moderate rain every 24–42 seconds, and light rain every 45–70
  seconds. A sudden downpour pulls an already-scheduled strike forward.
- Eighteen distraction events with weighted selection, cooldowns, room tags,
  occupied-room weighting, distance fairness, active-event caps, and chained
  follow-ups.
- Procedural Canvas 2D art, shadowed lighting, flashlight, rain, dust,
  lightning, hiding slits, characters, and minimap.
- Procedural WebAudio with positional pan, distance attenuation, room/door
  occlusion, convolution reverb, rain, thunder, heartbeat, breathing, footsteps,
  doors, phone, pipes, music box, and event sounds. Continuous wind, randomized
  distant-door and floor-creak beds, stronger layered glass, window-rattle/drawer
  events, and a Settings sound-check panel.
- Reconnect with a token, including same-tab reloads, host restoration,
  disconnect grace, and socket-identity protection against stale close events.
- Cosmetic palettes and accessories, settings, sound captions, pause, how-to,
  spectator state, and results statistics.
- Vitest coverage for map integrity, sound propagation, event fairness, room
  flow, privacy, and full practice-bot matches.

### Fixed during initial build and review

- Map furniture and doorway collisions that previously made rooms unreachable.
- Results layout centering and lobby scroll position.
- Hidden-view layering, slit width, HUD letterbox spacing, and prep brightness.
- Practice lobby flash before the match starts.
- Old WebSocket close events scheduling a reconnect after a new session.
- Reverb path not passing through the convolver.
- Results distraction count reporting only active events instead of all
  triggered events.
- Killer receiving event markers and visual sound positions at their source.
  Visual events are now same-room only and sound cues are direction-only.
- Entry door sound excluded from the killer's own audio.

### Known limitations

- No public matchmaking queue; private codes only.
- Windows are killer entrances, not two-way traversable openings.
- Bots are simple practice partners.
- No voice/text chat, progression, or persistent accounts.
- Desktop-first, no touch controls.
- Audio and accessibility have not had a professional mix or WCAG audit.
