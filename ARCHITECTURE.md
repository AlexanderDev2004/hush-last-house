# ARCHITECTURE

## System shape

```
┌──────────────────────────── Browser ────────────────────────────┐
│  index.html                                                      │
│    └─ main.ts                                                    │
│        ├─ net.ts ────────────── WebSocket ─────────────┐         │
│        ├─ input.ts                                     │         │
│        ├─ renderer.ts ─ art.ts / characters.ts         │         │
│        ├─ audio.ts (WebAudio synthesis)                │         │
│        └─ ui.ts (screens, HUD, captions)               │         │
└────────────────────────────────────────────────────────┼─────────┘
                                                         │
┌──────────────────────────── Node process ───────────────┼─────────┐
│  index.ts: HTTP + Vite middleware / static files        │         │
│    └─ WebSocketServer /ws ─ session, enter, reconnect    │         │
│         └─ GameRoom (room.ts)                            │         │
│             ├─ movement + collision (shared geometry)    │         │
│             ├─ sound.ts (room graph, audibility)         │         │
│             ├─ events.ts + events_runtime.ts            │         │
│             └─ nav.ts (A* bots)                         │         │
└──────────────────────────────────────────────────────────┴─────────┘
```

There is one origin and one process. Development uses Vite middleware; production
serves the built client from `dist/client`. `/ws` is upgraded by `ws`.

## Dependency rules

```
shared/protocol ──> shared/types
shared/map ───────> shared/types
shared/geometry ──> shared/map + shared/types

server/room ──────> shared + server/sound + server/events + server/nav
server/index ─────> server/room + shared/protocol
client/* ─────────> shared; client modules may depend on renderer/audio/ui
```

The shared layer has no DOM, Node, or WebSocket dependencies. Server modules do
not import client modules. Client modules do not import server modules. This
keeps the authoritative simulation testable and prevents accidental sharing of
server-only data into the browser bundle.

## State ownership

| State | Owner | Transport |
|---|---|---|
| Phase, timers, win condition | `GameRoom` | snapshot + results |
| Role, body, vitals, hiding state | `GameRoom` | `self` in snapshot |
| Survivor positions | server | never sent to killer in hunt |
| Killer position | server | never sent to hidden survivors |
| Door state | server | filtered snapshot |
| Spots disturbed/searched/checked | server | filtered snapshot |
| Normal/thorough search and check progress | server | filtered snapshot |
| Post-search breath recovery window | server | hidden-view recovery seconds |
| Weather rain/wind | server | snapshot |
| Event definitions | shared? no — server `events.ts` | only event views |
| Audio synthesis | client | sound messages |
| Interpolation, camera, input prediction | client | local only |
| Cosmetics | server player state | room + player/snapshot views |

## Request lifecycle

1. Client opens `/ws` and sends `enter` with name, code, practice role, map id,
   or token.
2. Server creates or joins a room, sends `welcome` with a session token, then
   `room`. The host can change the location while the room is still a lobby.
3. Host sends `start`; server validates host and minimum player count, assigns
   roles, sends `match`, and enters `prep` with that map's clock.
4. Clients send input at up to 30 Hz. Server moves bodies, applies collision,
   updates doors, and checks interactions.
5. At 15 Hz the server sends each client a snapshot built for that player.
6. Sounds are pushed immediately as independent messages. They carry no source
   coordinates.
7. At phase transitions the server sends `match`/`room`/`results` as needed.
8. On results, the host can `rematch` or `toLobby`; anyone can `leave`.

## Module responsibilities

### Shared

- `map.ts`: the original residence's rooms, surfaces, tags, furniture, doors,
  windows, hiding spots, lights, entries, spawns, and palettes. Pure data plus a
  few appended furniture records.
- `maps.ts` and `maps/`: the six-map registry and the five generated plans.
  Every definition is self-contained and carries its own clocks and palette.
- `geometry.ts`: wall derivation, per-map static/dynamic solids, AABB
  resolution, nearest door/spot, shared `E` target selection (door wins at its
  threshold and on ties), line-of-sight helpers, room lookup, bounds.
- `hideActions.ts`: the physical decoy vocabulary for each hiding-view type and
  its breath cost. Shared so server validation and client prompts agree.
- `protocol.ts`: constants, wire message unions, per-role view types, sound
  labels, and the shared accessory catalog.
- `types.ts`: base geometry and gameplay types shared by data and simulation.

### Server

- `index.ts`: process host, HTTP, WebSocket sessions, reconnect token index,
  rate/size limits, heartbeat, room lifetime, static serving.
- `room.ts`: the match state machine, input validation, movement, interactions,
  snapshots, bots, results, and per-player filtering.
- `sound.ts`: room-transmission graph, audibility, jitter, labels.
- `events.ts`: distraction definitions and pure selection/chain helpers.
- `events_runtime.ts`: active-event runtime shape.
- `weather.ts`: pure thunder/lightning interval scheduling, scaled by rain
  intensity and testable without a running room.
- `nav.ts`: per-map A* grid, door-lane carving, and path smoothing for bots.

### Client

- `main.ts`: orchestrates state, net callbacks, input callbacks, local movement,
  camera smoothing, sound dispatch, dev harness, and screen transitions.
- `net.ts`: socket lifecycle, intent, pings, reconnect, protocol dispatch.
- `ui.ts`: DOM construction and all non-canvas UI, including the hidden decoy
  control, normal/thorough search and check progress, and post-search recovery.
- `renderer.ts`: active-map camera and painted world, lighting/masks, events,
  slits, characters, rain/dust/lightning, cues, minimap.
- `art.ts`: bespoke mansion rendering, generated rendering for the five new
  plans, and character preview.
- `characters.ts`: procedural bodies, poses, accessories.
- `audio.ts`: WebAudio graph and all synthesized sounds, including the continuous
  wind bed, rain, drone, distant doors, floor creaks, and event effects.
- `input.ts`: keyboard state, actions, hold/sprint/listen state, `F` for the
  survivor decoy or killer quick check, and `R` for the killer thorough search.

## Data-driven content

Adding a room, hiding spot, door, window, entrance, light, palette, or event is
data work, not a new interaction script:

- Map content lives in arrays; geometry and collision derive from them.
- Hiding views use the shared `HideView` union.
- Event behavior is selected from tags and runtime fields.
- UI labels are derived from shared names and sound labels.

The renderer still has authored furniture drawing functions; adding a new
furniture type requires an art case, but adding a room built from existing types
does not.

## Privacy boundary

The important architectural boundary is not just server/client; it is **per
player**. `snapshotFor(player)` and `emitSound` construct distinct payloads for
each recipient. There is no global snapshot broadcast. This is why sound is
pushed separately from snapshots: audibility, room, pan, and bearing are
listener-specific.

A hidden survivor's client literally does not receive the data needed to draw
the house. A modified client can only display what the server included.

## Rendering pipeline

1. The active map is painted once into an offscreen canvas. The residence uses
   its bespoke painter; new plans use a generated shell plus authored room kits.
2. Camera chooses a target based on role/hiding; clamps to the active map bounds.
3. World layer: floor, furniture, doors, players, event ground effects.
4. Light layer: ambient darkness, practical lights, flashlight cone (killer),
   local survivor visibility, event lights, and the brief lightning exposure that
   lowers the darkness mask and adds a cold flicker.
5. Hiding layer: slit mask and wooden bars, applied in prep and hunt.
6. Overlay: weather, cues, listening ring, letterbox, grain, vignette, HUD.
7. Minimap is painted from room and door data on demand, never from hidden
   state.

## Failure handling

- A room tick error is logged and does not stop other rooms.
- Unknown/malformed messages are ignored; invalid actions produce a notice.
- The server clamps `dt` and validates distances to prevent teleport requests.
- The client ignores stale sockets using object identity.
- If a disconnect exceeds the grace period, the body is removed and, if
  necessary, the match ends. A disconnected killer cannot leave survivors
  waiting forever.
- The client surfaces reconnecting/connection-restored states without granting
  extra information.

## Extension points

- Add a seventh map by adding a `MapDefinition` (or a `makeMap` seed) to the
  registry and letting the generic painter render it. Keep the room/door/spot
  contracts; run the all-map reachability test.
- Add survivor traits as server-side modifiers to speed, breath, nerve, or
  search timing, replicated only as needed.
- Add a new event by adding a definition, optional visual case in the renderer,
  and optional chain target.
- Replace bots with external agents by driving the same input messages; the
  server does not distinguish a bot from a human except for assignment and
  send routing.
