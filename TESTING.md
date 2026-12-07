# TESTING

## Commands

```bash
bun run typecheck   # tsc --noEmit
bun run test        # vitest run
bun run build       # vite build
bun run start       # production server, port 4321
```

The default test suite runs in Node with a 20-second timeout. It does not need a
browser or an audio device.

## Automated coverage

### `tests/map.test.ts` — 5 tests

- Unique ids and valid room/furniture/hiding-spot references.
- Every hiding spot's approach and hide point are inside its declared room.
- Every room has walkable floor, is reachable from the survivor spawn, and every
  hiding spot has a reachable approach cell.
- Every killer entrance is inside a room, has exactly one door or window, that
  opening exists, and the entrance is not buried in furniture.
- Walls exist near every hiding place.

This file is the contract for changes to `src/shared/map.ts` and geometry. It has
already caught furniture blocking doorways and unreachable rooms.

### `tests/sound.test.ts` — 4 tests

- Same-room sound is clearer and less muffled than sound through walls.
- Opening a door increases audibility and reduces muffle.
- Distance attenuates gain; facing produces left/right pan.
- An unknown room path fails closed rather than becoming louder.

### `tests/events.test.ts` — 4 tests

- Every sound event has a readable caption label.
- Active cooldowns are never selected.
- The director prefers rooms away from the killer.
- A broad sample produces variety rather than one repeated event.

### `tests/room.test.ts` — 10 tests

- Random killer assignment; the test helper pins the random choice so both
  connected humans can be selected in turn.
- Every catalog accessory is accepted; unknown accessories fall back to none and
  out-of-range palettes clamp to the last palette.
- Killer snapshot contains no players; prep survivors never receive the killer.
- Committed survivor snapshot loses map, doors, spots, and players.
- Search evasion while holding breath; death when not holding.
- Survivor survival at timeout; automatic hiding; unique hiding spots.
- Sound messages carry a direction but no source coordinates.
- A disconnected seat survives the reconnect grace and can be restored.
- Killer entry opens a door and starts the intro.

### `tests/bots.test.ts` — 3 tests

- A full solo survivor practice match reaches hunt and results with all four
  survivor bots hidden and a valid result payload.
- A human killer practice room assigns four survivor bots and waits for the
  killer.
- Results do not reveal survivor spot text before the match ends; the final
  payload contains the survivor count.

### `tests/maps.test.ts` — 6 tests

- The registry contains exactly the six planned locations, with distinct names
  and clock relationships.
- Every map's room, furniture, hiding spot, door, window, entrance, and spawn
  references are valid and contained.
- Every room, killer entrance, and hiding approach is reachable from the
  survivor spawn in every map.
- A selected school practice reads the school's own preparation and hunt clocks.
- A host map switch survives into snapshots and room views.
- A hiding check and killer search resolve against the selected map's own
  hiding-spot list.

### `tests/hide-actions.test.ts` — 2 tests

- A hiding-place decoy emits exactly one spot-appropriate sound in another room,
  spends the spot's action, costs the shared breath amount, and sends no source
  coordinates.
- Every hiding-view type has a label and a sound.

### `tests/killer-checks.test.ts` — 2 tests

- A held breath defeats a quick check; the check is spent, does not count as an
  evasion, and a subsequent full search still resolves the survivor.
- An unheld breath produces a killer clue without eliminating, marks the spot
  checked, rejects a second check, and a subsequent search can still kill.

### `tests/search-variants.test.ts` — 2 tests

- A thorough search is slower than a normal search and catches an unheld breath
  at its midpoint, before the final resolve.
- A survivor who holds through the midpoint and final resolve evades the
  thorough search and receives one search-evasion count.

### `tests/breath-recovery.test.ts` — 3 tests

- Surviving a search opens a recovery window and releasing breath refills faster
  than the normal recovery rate.
- Holding through the window drains breath and spends the recovery opportunity
  without refilling it.
- The recovery cue is a labelled sound with no coordinates, delivered to the
  survivor and never to the killer.

### `tests/interactions.test.ts` — 3 tests

- The Bedroom Wardrobe hiding spot and foyer door overlap in the map; the door
  wins when the player is closer to it, while the spot wins at its approach.
- At the Laundry Cupboard/back-hall and East Bedroom/bath overlaps, a door stays
  selected at its collision threshold even when the spot is technically closer;
  the spot still wins at its own approach.
- Out-of-range interactions return no target.

### `tests/weather.test.ts` — 2 tests

- Heavy rain produces shorter thunder/lightning intervals than moderate or light
  rain.
- Intervals stay positive and bounded across out-of-range rain values.

### `tests/reports.test.ts` — 3 tests

- A bug report builds a `[Bug]` title, Markdown body, and a validated,
  prefix-safe attachment.
- A feature request builds a `[Feature]` title and works without attachments.
- Invalid types, empty subjects/details, and unsupported attachment extensions
  are rejected.

### `tests/` total

**49 tests across 13 files.**

## Manual browser checks

Start `bun run dev`, open `http://localhost:4321/?dev=1`. The dev harness adds:

```js
window.__hush.state          // live client state
window.__hush.autoHide()     // walk to the nearest hide spot and hide
window.__hush.walkTo(x, y)   // dev-only movement helper
window.__hush.showFakeResults()
window.__hush.audio         // AudioEngine for checking context state
```

Checks performed during the multi-map review:

- Select each of the six locations in practice; confirm the snapshot map id,
  painted world dimensions, room/spot counts, and preparation clock.
- Confirm **Enter Alone** opens with **Random location** selected, starts one of
  the six maps, and accepts a pinned map from the practice selector.
- Hide and commit in a practice survivor round; confirm the hunt shows one
  hiding-place decoy, using it changes the button to SPENT, produces a sound
  caption/toast, and leaves no console errors.
- In a killer practice hunt, approach a spot and press F: confirm the quick
  check prompt, a short check progress, the checked marker, and that the check
  alone does not eliminate. A subsequent E search should resolve it; no console
  errors.
- In the same hunt, press R near a spot: confirm the thorough search prompt,
  the slower progress, and the stronger survivor panel. Release breath before
  the midpoint to confirm the earlier resolve; hold through it to confirm the
  final evasion.
- Run two isolated browser clients through a public match to results: hide and
  commit, hunt, complete a search, verify the elimination and winner on both
  clients, then rematch into preparation.
- Stand at the foyer door beside the Bedroom Wardrobe hiding spot: confirm the
  prompt says `E open door` rather than a search prompt, and that pressing E
  toggles the door without starting a search.
- At the Laundry Cupboard, close the back-hall door, then walk back into it until
  collision stops you at 22 units: confirm the prompt is `E open door`, not a
  search. Move to the cupboard approach and confirm the search prompt returns.
- Open a private lobby: confirm ten palette swatches and eight accessory chips;
  select Wine, then each of Beanie, Mask, Headphones, and Earrings and confirm
  the preview changes. Start a two-client match and confirm the chosen palette
  and accessory render on the survivor body in preparation.
- At 1897×884 and 1366×768, open the lobby and confirm the full player list, map
  panel, body preview, cosmetics, readiness toggle, and both action buttons fit
  without a scrollbar or clipping.
- In the lobby, confirm every human card shows **Ready** or **Not Ready**.
  Confirm the button starts as **Not Ready**, changes to **Ready — Waiting**,
  and toggles back. Confirm bots show **Ready**, and there is no killer-preference
  toggle. Start a two-client match and confirm exactly one killer is chosen.
- After surviving a search, confirm the recovery panel appears, release Space,
  and verify the breath bar refills faster than normal. Repeat while holding to
  confirm the window drains instead of refilling. Confirm the survivor's sound
  log shows “a chance to breathe” when the window opens and the killer's log
  does not.
- Select The Calder Hotel in the lobby; confirm the host picker, the 1:45/5:00
  clock, and that the server and renderer both report `hotel`.
- Start a clinic killer hunt; confirm the 4:15 clock, entry prompt, minimap, and
  no console/page errors.
- Inspect the school, office, retail, clinic, and hotel preparation renders.

Checks performed during the first-playable review:

1. **Menu:** desktop layout, name field, create/join/solo entry points, how-to
   and settings buttons, grain/vignette, aside fade.
2. **Lobby:** create a house, add bots, palettes/accessories, ready state, host
   start control, scroll position after adding players.
3. **Practice survivor:** selector → prep → auto-hide → commit → hunt → hiding
   view → results. No console or page errors.
4. **Practice killer:** waiting card → dynamic entry card → hunt → listen
   overlay → map → search prompt. No console or page errors.
5. **Hidden view:** slit and wooden bars, breath/nerve bars, search progress,
   nearby killer presence, sound captions.
6. **Results:** winner, reason, survivor rows, killer stats, rematch/lobby/leave
   actions, centered layout.
7. **Settings/how-to:** modals open and close, pause menu, Escape behavior.
8. **Sound check:** the Settings panel exposes glass, footsteps, window-rattle,
   door-slam, wind, floor-creak, distant-door, and recovery-breath previews. All
   previews ran with an AudioContext in the `running` state and no console
   errors. The continuous wind layer was present at its expected mode gain. The
   actual loudness/mix was not heard through headless output.
9. **Weather and lightning:** a practice prep server reported shared rain/wind
   values; after nineteen seconds the values and the client's smoothed rain
   intensity and audio rain gain had changed. Both stayed in the 0–1 range. A
   forced lightning exposure was inspected in prep and hunt; it lowered the
   darkness mask, revealed the room and bodies, then decayed. No console errors.
10. **Map:** survivor prep map and killer hunt map; hidden/dead players cannot
   open it.

Screenshots are kept in `.amp/in/artifacts/` for local review and are not
committed.

## Two-client multiplayer check

This was performed against the development server with two isolated browser
contexts and a recording wrapper around the client WebSocket.

1. Context A created a house and recorded its code.
2. Context B entered the code and joined.
3. Both saw the same player list. A had host controls; B's start button was
   disabled.
4. An unknown code (`ZZZZ`) produced "No house with that code." and no snapshot.
5. Host started; both received roles (one survivor, one killer) and snapshots.
6. The survivor auto-hid and committed; the room transitioned to hunt.
7. The survivor snapshot contained zero players, doors, and spots. The killer
   snapshot contained zero players.
8. Captured sound messages had `roomId`, `bearing`, `gain`, `pan`, and `muffle`,
   with no `x` or `y`.

The check reached a stable hunt rather than a natural result; the full match
through results is covered by the practice bot simulation.

## Reconnect check

Performed with same-tab browser reloads and the real server:

1. Lobby: created a house, reloaded, and confirmed the same player id, room code,
   and host seat returned.
2. Intentional leave: left the lobby, reloaded, and confirmed the resume token
   was cleared and the menu stayed up.
3. Practice preparation: hid in the foyer coat closet, reloaded, and confirmed
   the same player id, role, room code, phase, and hidden spot returned.
4. The token is stored in `sessionStorage` (per tab), refreshed on close and
   reattach, and the server holds a disconnected body for 45 seconds.
5. A socket-identity guard prevents the old socket's close handler from
   detaching a body that has already reattached.

## Production check

Performed on port 4322:

```bash
bun run build
$env:PORT=4322
bun run start
```

- `/` returned 200.
- The hashed JavaScript asset returned 200.
- `/favicon.svg` returned 200.
- Creating a house over `/ws` succeeded.
- No browser console or page errors were observed.

### Report form check

Run against the production server on port 4323 with a deliberately missing
`GH_CLI_PATH` so a submit cannot create a real issue:

- Opened **Report a Bug** from the main menu, filled subject/details, attached a
  PNG, and submitted. The real `/api/report` route returned 503 and the form
  displayed `GitHub CLI is not installed on the server.`; no temporary files were
  left behind.
- Restarted with a stub `GH_CLI_PATH` executable that records its arguments and
  returns a GitHub issue URL. The real endpoint returned 201; the stub saw
  `issue create --repo AlexanderDev2004/hush-last-house --title [Bug] ... --body-file
  ... --attach ...`, and both the Markdown body and the 32,451-byte PNG existed
  when it ran. The UI hid the form and showed **Thank you.** with **Send another
  report**; the returned issue URL stayed out of the UI.
- Intercepted `/api/report` with a 201 response as a second check of the browser
  success state: the attachment arrived as a `data:image/png;base64,` payload.
- At 390×844 the report panel stayed inside the viewport with no horizontal
  overflow and the submit button remained visible. The current desktop modal,
  success, and mobile screenshots are in `.amp/in/artifacts/95-*` through
  `97-*`.
- A live GitHub issue was not created during automated verification. The
  installed `gh` 2.100.0 supports `issue create --attach`; the production host
  still needs `gh` plus `GH_TOKEN`/`GITHUB_TOKEN` to use the feature.

The test server was stopped afterward. Start `bun run dev` to preview the game
on port 4321.

### GLSL post-process check

Run against the production server on port 4323 at 1440×900:

- On a fresh session, **Atmospheric shader** was unchecked, `#post` was hidden,
  `renderer.shaderActive` was false, and the CSS grain layer was visible.
- Enabled **Atmospheric shader**: `#post` became a live WebGL2 context at
  1440×900, the shader pass became active, `gl.getError()` returned 0, and the
  CSS grain layer hid while the shader grain was active.
- Turned **Atmospheric shader** back off: `#post` hid, `renderer.shaderActive`
  became false, and the CSS grain layer returned.
- Toggled Film grain off and on: `renderer.grain` changed to false/true while the
  CSS fallback layer stayed hidden, so the shader uniform is following the
  setting.
- At `deviceScaleFactor: 2`, the game canvas measured 2880×1800 while `#post`
  measured 1440×900, confirming the CSS-resolution cap for the post pass.
- Compared the Canvas-only frame with the GLSL frame in the menu and practice
  preparation. The shader adds only a barely visible cold grade, wet-lens
  texture, edge aberration, and grain while leaving the HUD and screens readable.
- Restarted Chrome with `--disable-webgl`: `#post` was hidden, the renderer
  reported the shader inactive, and the CSS grain layer was visible again. No
  page errors.
- The current comparison captures are
  `.amp/in/artifacts/116-shader-menu-barely.png` through
  `119-shader-prep-raw-barely.png`. The opt-in default, Settings toggle, and
  enabled-menu captures are `.amp/in/artifacts/120-*` through `122-*`.

### CI/CD and build-version check

- `bun run version:print` returned `v1.9.0+3617171` at the local HEAD. Running
  the script with a synthetic `GITHUB_SHA` returned `v1.9.0+abcdef0`, confirming
  the Actions path uses the workflow commit.
- The production bundle contained the same value, and the browser rendered it as
  `v1.9.0+3617171` in the menu, inside the game HUD, and at 390×844. The HUD
  stamp did not overlap the Pause control.
- The release bundle was reproduced locally with the workflow's `tar` command:
  it contained `dist/client`, `src`, `scripts`, `public`, `package.json`,
  `bun.lock`, and `README.md`.
- `.github/workflows/ci-cd.yml` parsed as valid YAML with `verify` and `deliver`
  jobs. The workflow has not run from this local checkout; it will run after the
  commit is pushed. There is no hosting target, so the delivery job publishes a
  versioned artifact instead of pretending to deploy.
- Build-version captures are `.amp/in/artifacts/123-version-menu.png` through
  `125-version-mobile.png`.

## Performance and soak checks

Not yet completed:

- Full map-length human match with two or more active clients.
- Long session with repeated rematches.
- Renderer profiling at 1920×1080 and DPR 2.
- Packet trace under packet loss and delayed pong.
- Memory growth from rooms, audio nodes, and event timers.

## Honest gaps

- Headless screenshots cannot confirm audio output or mix quality.
- No automated browser test is committed; Playwright is a development
  dependency used for local verification, and scripts live in ignored `.amp/in`.
- The test suite covers simulation and data integrity, not browser rendering or
  accessibility.
- There is no CI configuration yet; commands are run locally.
