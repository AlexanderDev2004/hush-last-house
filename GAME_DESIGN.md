# GAME DESIGN

## Premise

**HUSH: The Last House** is an asymmetric multiplayer horror game about the
last few minutes before dawn. One player is the killer. The others are people
who have chosen a place to hide and then given up the right to see the house.

The design target is not a chase. It is the interval between a sound and the
decision to investigate it.

## Pillars

1. **The killer plays with information. Survivors play with fear.**
   The killer gets rooms, directions, and disturbances, never a live radar.
   Survivors get a slit of light, a heartbeat, and their own imagination.
2. **A hiding place is a decision, not a win button.**
   Every spot has a quality, a sensory character, and a counterplay. The killer
   can search it; the survivor can hold their breath, but not forever.
3. **The house is an actor, not a backdrop.**
   Doors, pipes, phones, televisions, curtains, weather, and the floor itself
   produce information and misinformation. Rain and wind are a shared,
   slowly-changing weather bed, not a fixed loop. Lightning briefly exposes the
   room and everything standing in it; strikes arrive more often as the rain
   becomes heavy.
4. **Fairness is invisible.**
   The game never gives the killer a coordinate and calls it instinct. Events
   avoid the killer's immediate space, avoid repeating, and sometimes happen far
   away as decoys.

## Roles

### Survivor

Preparation is the only time a survivor sees the whole location. They can move,
open and close doors, discover passages, inspect furniture, and choose a hiding
place. `E` enters a spot; `E` leaves before commitment; `R` locks in. The timer
commits everyone who has not chosen. When a hiding spot and a door are both in
range, `E` uses the nearer one, except that a door wins at its own threshold and
on an exact tie. Preparation is 75 seconds in the original residence and 85–105
seconds in the larger locations.

Once committed:

- The normal world is replaced by a hiding view: letterboxed darkness, a narrow
  slit, the spot's sensory description, breath, and nerve.
- The map, door states, other survivors, and the killer are removed.
- Nearby sounds arrive with role-appropriate caption text: a room name if the
  survivor is not hidden, otherwise "close by", "nearby", or "somewhere".
- A coarse killer presence can bleed through when he is within 360 world units.
  It has intensity and a bearing relative to the slit, not an exact position.
- Holding `Space` suppresses nerve drain but consumes breath. At zero breath the
  survivor gasps involuntarily. A gasp is a loud, directional sound cue.
- Each hiding place has one **decoy action**, bound to the spot's physical
  character: knock the wardrobe panel, kick the bed frame, sweep the curtain, or
  start the laundry machine. It costs 20 breath, is available only during the
  hunt, and is spent for the round. The server chooses a different, unoccupied
  room for the sound — never the exact hiding place — so the killer gets a real
  false lead. The actor receives the action feedback, but no target coordinates.
- When a killer searches the occupied spot, the survivor sees a progress bar.
  A normal search resolves only at the end; a thorough search tests the breath
  halfway through and again at the end. In both cases, letting go or running out
  of breath is fatal. The thorough version answers a survivor who waits until the
  last moment to hold.
- A quick check is shorter and has its own progress cue. Holding still defeats
  it, but the same breath is then unavailable for the following search. The
  check is information, not a kill; the killer still has to commit.
- Surviving a search opens a 3.5-second recovery window. Releasing breath during
  it refills at 36/s instead of 19/s. Holding through the window gives that
  recovery up, so the survivor has to decide whether the killer has really gone.
  A private relieved-inhale cue marks the moment the window opens; the killer
  never receives it.

### Killer

The killer waits outside during preparation with no survivor information. At
the transition, the server chooses one of 11 entrances, weighted toward the
entrances farthest from living survivors. Door entrances open a real door;
window entrances burst glass. The killer then has a 2.2-second entry card before
control begins.

The hunt is an investigation loop:

- `Q` listens: movement slows to 52%, sound cues become stronger, and a bearing
  appears toward a nearby survivor whose nerve is low. Listening has a cost.
- `Shift` sprints, draining stamina.
- `E` searches a nearby hiding place or opens a nearby door. If a spot and a
  door overlap, the nearer target wins, but a door wins at its threshold and on
  an exact tie. Search duration is 1.35s plus 0.28s per spot quality. Searching
  is a commitment; moving away cancels it.
- `R` commits to a thorough search. It takes 2.1s plus 0.4s per spot quality,
  making it the slower option. It tests breath at the midpoint and again at the
  end: a survivor who starts holding late is found at the midpoint.
- `F` makes a quick check of a nearby hiding place. It takes 0.72s plus 0.06s
  per spot quality and can be used once per spot. It is non-lethal: an unheld
  breath gives the killer a clue that someone is inside, while a calm survivor
  can hold through it and give him nothing. Only a full search eliminates.
- Doors and the bookcase passage can be opened and closed. Doors change both
  movement and sound transmission.
- Disturbed spots, searched spots, open doors, and environmental effects are
  evidence. The killer never receives the hidden survivor's coordinates, and
  visual event markers are only sent for the room the killer is currently in.

## Match flow

```
LOBBY
  choose name, one of ten palettes, one of eight accessories,
  Ready / Not Ready
  host adds bots or begins; the Killer is chosen at random
        |
        v
PREPARATION (75–105s public / 45–55s practice)
  survivors explore and choose spots
  killer waits with no information
        |
        v
HUNT (210–300s public / 180–220s practice)
  survivors are committed and isolated
  killer enters through a door or window
  18-event distraction director runs
        |
        v
RESULTS (18s)
  survivors win if at least one is alive
  killer wins if all are found
  rematch or return to lobby
```

## Signature system: the distraction director

Each distraction definition carries an id, category, weight, cooldown, duration,
sound, repeat interval, gain, room tags, display label, visual character, and
optional chain. The runtime chooses eligible rooms based on the killer's
position, occupied rooms, recent events, and active-event cap.

Important rules:

- The source is placed at a room anchor, not on a survivor.
- Events within 150 units of the killer are rejected as unfair jumpscares.
- Events 300–900 units away are preferred because they are investigable.
- Occupied rooms are down-weighted, not excluded. A survivor's room can become
  the source of an independent event, which makes "it must be them" unreliable.
- Events do not repeat immediately and have individual cooldowns.
- A maximum of two active events limits visual and audio noise.
- Chains are delayed follow-ups in another eligible room. A phone can stop, then
  the television wakes; a curtain can move, then a shape crosses the hall.
- Sound-only events are never drawn. Visual events are only drawn for a client
  in the same room. Everyone else gets the sound and must investigate.

The 18 events cover sound, environmental, and psychological categories: glass,
phone, chair, door slam, television, washer, faucet, falling picture, flickering
lights, curtain, radio, empty footsteps, pipes, music box, shadow figure, clock,
window rattle, and a drawer sliding open.

## Locations

The house is no longer the only place the last night can happen. Six locations
share the same rules but not the same routes:

| Location | Shape | Prep | Hunt | Why it plays differently |
|---|---|---:|---:|---|
| The Last House | 27-room mansion | 75s | 210s | The original dense residential loop; the bookcase passage and garage make short rotations possible. |
| Briarwood School | 23-room school | 105s | 300s | A long central corridor, a gym, an auditorium, and classrooms; crossing the spine is always a decision. |
| Meridian Offices | 13-room office floor | 90s | 260s | Open-plan sightlines and glass meeting rooms; few private corners and a dangerous central corridor. |
| Halcyon Retail | 13-room store | 85s | 245s | One enormous sales floor against a cramped back-of-house loop and loading dock. |
| St. Orla Clinic | 17-room clinic | 90s | 255s | Narrow exam rooms, a bright corridor, and treatment rooms full of equipment-like silhouettes. |
| The Calder Hotel | 19-room hotel | 105s | 300s | Repeating guest-room doors, a ballroom, and a service corridor behind the public floor. |

Large locations receive a longer preparation and hunt clock so that traversal
does not become the only difficulty. Search interaction time is unchanged; the
hunt clock is the map-level search budget. The host selects the location in the
lobby, and each client receives the selected map id in its snapshots. Practice
has the same selector before entering; **Enter Alone selects Random location by
default**, so a solo session can land in any of the six plans. A player can pin
a specific map from the practice selector.

## Information design

| Information | Survivor in prep | Hidden survivor | Killer in hunt |
|---|---|---|---|
| Own position / vitals | yes | own hiding view only | yes |
| Map | yes | no | yes |
| Door states | yes | no | yes |
| Other survivors | nearby only | no | no |
| Killer position | no | coarse presence only | own position |
| Sound source | room + direction | room only if audible; otherwise proximity | room + direction, no position |
| Event visuals | yes in the current room | yes in the hiding room | yes in the current room |
| Search progress | n/a | yes while being searched/checked; thorough has a midpoint check | yes while searching/checking |
| Hiding-place decoy | n/a | one use per spot; no target room in payload | hears the false sound, no source coordinates |
| Hiding-place check | n/a | hears the check; one per spot; no position payload | own progress; one per spot; no survivor list or coordinates |
| Results | after match | after match | after match |

The wire protocol reflects the same table. A client cannot opt into extra data.

## Balance choices

- Survivors are faster than the killer in a straight line when sprinting
  (232 vs 214), but sprinting is loud and limited by stamina.
- The killer walks faster than a survivor walking (170 vs 158), so a survivor
  cannot simply circle forever at base speed.
- Preparation is long enough to learn a route but short enough that a second
  choice is expensive.
- Hunt duration is long enough for a patient killer to search a wing, but not
  the whole house twice.
- Spot quality increases search time and reduces nerve drain; it does not make a
  spot immune.
- Hiding-place decoys cost 20 breath and are one-use per spot per round. They
  trade a little survival resource for misinformation; the killer can still
  learn the building's soundscape and tell some decoys from real disturbances.
- Hiding-place checks are one-use per spot and shorter than searches. They give
  the killer a low-cost way to test a room, but a held breath turns the check
  into wasted time. Searching remains the only way to eliminate.
- Normal searches are faster and let a survivor begin holding late. Thorough
  searches take longer and punish that timing, but drain more of the survivor's
  breath and give them more time to prepare. Neither search reveals a position.
- Search recovery is deliberately conditional: the fast refill only works while
  the survivor is not holding. It rewards reading the killer's departure, not
  simply waiting for a timer to restore a resource.
- The killer's listening ability reveals a bearing only when a survivor's nerve
  is already low. It rewards pressure and punishes panic without being a radar.
- The killer's entry is chosen away from survivors, but never reveals them.

## Social design

No voice chat. Players can share a code out of band, but inside the house they
must interpret the same ambiguous signals. The absence of a chat channel is a
design choice: it preserves the horror of not knowing whether the person in the
wardrobe next to you is breathing or whether it is the house.

## Art and tone

The visual language is an original painted top-down mansion: warm paper, cold
shadow, hand-drawn furniture, wet stone, amber practical lights, and a nearly
black exterior. Characters are procedural silhouettes with ten named palettes
and eight accessories. The soundscape pairs a continuous wind-and-rain bed with a
low drone and unpredictable distant-door and floor-creak events. The UI is
editorial rather than arcade: serif display type, small uppercase labels, thin
rules, and restrained color.

The floor plan supplied with the brief informed the room programme and the
west/central/east organization. The geometry, furniture placement, hiding spots,
lighting, and all art are original; the plan is not shipped as a background.

## Deliberate limitations

- No public matchmaking queue.
- No two-way window traversal.
- No progression, currency, unlocks, or persistent profile.
- No voice, text, or emote communication.
- Bots are for practice and do not model human deception.

See `ROADMAP.md` for what comes after the first playable.
