# ROADMAP

This is a first-playable roadmap, not a promise of dates. The current build is
the baseline.

## Shipped in the first playable

- Six playable locations: The Last House, Briarwood School, Meridian Offices,
  Halcyon Retail, St. Orla Clinic, and The Calder Hotel.
- Per-location preparation and hunt clocks, scaled for larger layouts.
- One-use hiding-place decoy actions with server-selected false sound sources.
- One-use killer quick checks: non-lethal spot probes that expose an unheld
  breath but are defeated by a held one; full searches still eliminate.
- Normal and thorough killer searches: `E` for speed, `R` for a slower search
  that tests breath at the midpoint and again at the end.
- Post-search breath recovery: a 3.5-second window of 36/s refill when the
  survivor releases, with no recovery while they keep holding.
- A private relieved-inhale cue when the recovery window opens.
- One original 27-room mansion with 32 hiding places and 11 entrances.
- Public and practice lobbies with bots.
- Preparation → hiding → hunt → results loop.
- Role-filtered snapshots and direction-only sound information.
- Breath, nerve, stamina, search evasion, forced gasps.
- 18 distraction events with chains and fairness scoring.
- Procedural renderer and WebAudio.
- Typecheck, 46 tests, production build.

## Next — close the verification and fairness loop

1. **Two-human live match** across two browser contexts, including join errors,
   host controls, role assignment, and a full result.
2. **Reconnect drill:** drop a client during prep and during hunt, confirm the
   token restores the same body and that the 45-second elimination rule is
   visible.
3. **Production smoke:** `bun run build && PORT=4322 bun run start`; load the
   built client and run a WebSocket join.
4. **Privacy regression tests:** assert sound payloads have a bearing and no
   `x`/`y`, and that a killer snapshot contains no survivor `players` or
   out-of-room event visuals.
5. **Audio listening pass** on headphones: master/ambience/effects balance,
   muffle clarity, heartbeat not fatiguing, and no clipping when thunder and an
   event coincide.

## Next — depth without adding more locations

- **More evidence:** leave a door ajar, a dragged chair, or a recently disturbed
  spot as persistent, readable evidence with an age/decay visual.
- **Spot-specific interactions:** a loose wardrobe door, a phone within reach,
  or a curtain that can be pulled to create a deliberate decoy.
- **More event chains:** a phone → footsteps → door slam sequence that moves
  through rooms and makes the killer commit to a route.

## Later — product features

- **Public matchmaking:** a small queue that groups players by region and
  language, with a warm-up lobby and host migration. This requires persistent
  rooms or a matchmaking service, not just a new button.
- **Private friends list / invite links:** a shareable URL that pre-fills the
  house code.
- **Spectator/replay:** a post-match timeline of rooms, sounds, searches, and
  decisions that reveals information only after results.
- **Progression:** cosmetic-only unlocks tied to survival achievements, with no
  gameplay power.
- **Map-specific tuning:** use real playtests to refine the six location clocks,
  route pressure, and hiding-place quality before adding a seventh plan.
- **Accessibility:** remappable controls, reduced motion, high-contrast sound
  captions, and a screen-reader-friendly lobby.
- **Moderation:** report/block tools and a server-side lobby ban list if public
  matchmaking ships.

## Explicitly not planned

- Voice chat inside a round. It would collapse the information asymmetry.
- Exact killer radar or survivor outlines as purchasable perks.
- Client-authoritative movement or outcomes.
- Copying the reference floor plan as a static background.
- A battle pass before the core game has been played by real groups.

## Success checks for the next milestone

- Two humans can finish a match without developer intervention.
- A reconnect resumes the same body and the correct role-filtered view.
- No sound or snapshot payload contains a hidden body position.
- A new player can understand the controls from the How to Play panel and finish
  one practice round without external explanation.
- At least one playtest reports a moment where they misread a house sound as a
  player, and the game gave them enough information to learn from it.
