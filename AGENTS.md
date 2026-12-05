# HUSH project instructions

This is a self-contained Bun + TypeScript project. Work only inside this folder.

## Commands

- Install: `bun install`
- Dev server: `bun run dev` (port 4321)
- Typecheck: `bun run typecheck`
- Tests: `bun run test`
- Build: `bun run build`
- Production: `bun run start`

Use `bun`; do not introduce npm, pnpm, or a second lockfile.

## Invariants

- The server owns positions, phases, roles, hiding commitment, searches,
  eliminations, events, timers, and results. The client may render and predict
  locally, but it must not decide outcomes.
- Never send hidden survivor positions to the killer. Never send the killer or
  other players' positions to a committed survivor. Sound messages carry only a
  room, gain, pan, muffle, and a quantised bearing.
- Hiding-place decoys are one-use per spot, resolved by the server. The target
  room is server-selected and never equal to the hiding room; the action payload
  must not carry a target position or room.
- Killer quick checks are one-use per spot and non-lethal. Only a full search may
  eliminate; a check must never send a survivor position or count as an evasion.
- A thorough search takes longer than a normal search and must test the
  occupant's held breath once at its midpoint before the final resolve. Both
  search modes remain server-authoritative and send no survivor position.
- Post-search recovery is server-timed. It only opens after a survived full
  search, only refills while the survivor is not holding, and must not be
  triggered by a quick check, an empty search, or a client request. Its
  `recovery` cue is private to that survivor and must never reach the killer.
- The shared `E` action must resolve the nearest valid hiding spot or door. A
  door wins within its threshold, where collision can leave the player closer to
  an overlapping spot, and doors also win exact ties.
- Keep map data in `src/shared/map.ts` for the original residence and in
  `src/shared/maps.ts` plus `src/shared/maps/` for every other location;
  collision and wall generation in `src/shared/geometry.ts`; event definitions
  in `src/server/events.ts`.
- Do not replace procedural art or audio with copied assets. If an external
  asset is ever added, record its licence in the repository first.
- Hiding spots must remain reachable, unique, and inside their declared room.
  Run the map tests after moving walls, furniture, doors, windows, or spots.

## Style

- TypeScript strict mode, ES modules, `.ts` import extensions.
- Match the existing dark, restrained UI language; avoid generic game-dashboard
  styling.
- Add tests for observable contracts and server-side invariants, not private
  implementation details.
- The `.amp/in/` folder is scratch and is ignored. Do not commit screenshots or
  throwaway Playwright scripts.

## Before finishing

Run `bun run typecheck`, `bun run test`, and `bun run build`. For visual changes,
inspect a rendered browser state as well as the build output. Update
`PROJECT_STATUS.md` and the matching design/engineering document when behavior
changes.
