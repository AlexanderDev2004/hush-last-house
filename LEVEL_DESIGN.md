# LEVEL DESIGN — THE LAST HOUSE AND THE FIVE NEW LOCATIONS

## From plan to playable house

The supplied architectural plan defined a modern single-storey estate with a
west bedroom wing, a central public core, an east service/guest wing, and a
northern patio/pool edge. HUSH keeps that programme but builds an original
geometry around game needs:

- long sightlines through the living/kitchen core;
- narrow transitions into both wings;
- loops around the kitchen island, living room, gallery, and east hall;
- dead ends with valuable hiding places;
- exterior windows that matter acoustically and as killer entrances;
- a secret bookcase passage that creates a late-route surprise.

The floor plan is not used as a background image. Every wall, door, piece of
furniture, hiding place, light, and entry is authored in `src/shared/map.ts`.

## The five new locations

The second architecture sheet supplied a school, an office complex, a retail
store, a clinic, and a hotel. Those five unmarked plans were used as programme
references, not copied: each became an original playable shell built from room
rectangles and room kits in `src/shared/maps/`.

| Map | Programme | Shape and route idea |
|---|---|---|
| Briarwood School | school | Gym and auditorium anchor a 23-room plan around a long central corridor; classrooms, a kitchen, and a boiler wing create short and long rotations. |
| Meridian Offices | office complex | An open office and glass meeting rooms sit above and below a single dangerous corridor; the server room and archive are quiet dead ends. |
| Halcyon Retail | retail store | One huge sales floor faces a cramped stockroom/loading loop; the long sightline is the trap, not the room count. |
| St. Orla Clinic | clinic | Six exam rooms, a bright corridor, imaging, pharmacy, and treatment rooms; equipment silhouettes make the small rooms ambiguous. |
| The Calder Hotel | hotel | Public lobby, bar, dining, and ballroom above a repeating guest-room grid and a service wing behind it. |

The larger plans receive longer preparation and hunt clocks (see
`GAME_DESIGN.md`). Furniture and section names are original even where the room
programme follows the reference sheet. The generated painter draws floors,
walls, doors, windows, furniture, signage, and hiding studs from data; no
floor-plan image ships with the game.

## Scale and topology

- 27 rooms plus exterior grounds.
- 35 doors/openings including sliders and a secret passage.
- 19 windows.
- 15 light fixtures.
- 32 hiding places of quality 1–3.
- 11 killer entrances: 7 doors/sliders and 4 windows.

World units are approximately centimetres. The house is roughly 2,100 × 1,150
units of built interior, inside a larger exterior frame that lets the camera and
weather breathe without showing the edge of the world.

```
NORTH
  patio / pool / garden
  ┌──────────── west ───────────┬──── central ────┬──── east ────┐
  │ master suite   corridor    │ breakfast       │ den          │
  │ master bath                │ kitchen         │ library      │
  │ closet                     │ pantry          │ east hall    │
  │ study          long        │ gallery         │ garden bed   │
  │ bath           corridor    │ foyer / living  │ linen/bath   │
  │ west hall                  │ dining          │ laundry      │
  │ bedrooms 1–2   bedroom 3   │                 │ mudroom      │
  └────────────────────────────┴─────────────────┴──── garage ──┘
SOUTH
  front entrance / path
```

## Wing identities

### West wing — privacy and dead ends

Master suite, master bath, walk-in closet, study, bath, west hall, two bedrooms,
and a third bedroom off the long corridor. The wing is quiet, carpeted, and full
of doors. Its dead ends are the master bath, walk-in closet, study, and the two
southern bedrooms.

Hiding identities:

- **Master wardrobe (quality 3):** excellent concealment, but the killer can
  search it from the bedroom door with little exposure.
- **Under the master bed (2):** strong sound conduction through the floor.
- **Walk-in closet cupboard (2):** coats and shoulders, a narrow slit.
- **Bath cabinet (1):** loud pipes and bottles; a bad place to panic.
- **Study filing cabinet (1):** visible from the desk; little protection.

### Central core — exposure and loops

Foyer, living, dining, kitchen, breakfast, gallery, pantry. This is the social
heart of the house and the most dangerous open space. The kitchen island and
living furniture create small loops, but the long north windows and open
archways expose movement.

Hiding identities:

- **Foyer coat closet (3):** close to the front door and the killer's most
  likely entry. Excellent concealment, terrible location.
- **Window seat (1):** rain and glass; visually exposed.
- **Hall cabinet (2):** near the stopped clock and the gallery phone.
- **Pantry shelves (2):** a tight dead end, but the shelves block the door.
- **Broom cupboard (1):** the door does not latch.
- **Living curtains (1):** a seam of vision, almost no protection.
- **Under the living sofa (2):** low, dusty, central.
- **Dining buffet (1):** silverware and polish; close to the back hall.

### East wing — service, noise, and machines

Television room, library, east hall, garden bedroom, linen, guest bath, laundry,
mudroom, back hall, and garage. The wing is a machine for incidental noise:
appliances, pipes, the garage, the television, and the outside doors.

Hiding identities:

- **Garden wardrobe (3):** a long, quiet room with a window.
- **Under the garden bed (2):** cold floor and a view of the window.
- **Linen cupboard (3):** dry, dark, and close to the guest bath.
- **Laundry cupboard (2):** powder, lint, pipes.
- **Behind the machines (1):** a narrow gap beside a working appliance.
- **Mudroom locker (2):** boots and coats, next to the side door.
- **Car trunk (2):** metal, petrol, and a loose latch.
- **Behind the garage boxes (1):** many noises, many exits.
- **Media cabinet / under the den sofa (1/2):** near the television and the
  garden doors.
- **Reading curtains (1):** beside the secret shelf.

### Exterior — weather and approach

The patio, pool, garden path, porch, and front drive are not hiding zones. They
are the source of rain, wind, pool light, thunder, and the killer's approach.
Exterior doors are sealed to survivors during preparation. The killer can enter
through four windows, which produces breaking glass and puts him inside without
opening a door.

## Hiding-spot grammar

Every spot answers four questions:

1. **What does it cost to reach?** Distance from the central loop and the number
   of doors between it and a likely entry.
2. **What does it hide?** Quality 1 means a direct search is quick and nerve
   drains fast; quality 3 means the killer loses time and the survivor has more
   composure.
3. **What does it show?** A slit, a seam, a low angle, or almost nothing. The
   hiding view includes a spot-specific sense line so the fiction changes.
4. **What does it sound like?** Carpet, wood, tile, stone, pipes, rain, or the
   garage. The room's surface and tags drive footstep and event selection.

No spot is safe in every dimension. The best concealment is often in the worst
room; the worst concealment can be in a room the killer has already cleared.

## Entrances and fairness

`ENTRY_POINTS` contains seven door/slider entrances and four window entrances:
the study, living room, television room, and guest bath. The server scores each
entrance by its distance from the nearest living survivor and chooses randomly
from the three farthest. This avoids spawning on top of a survivor while keeping
the choice unpredictable.

Door entries open the corresponding door and make a door sound. Window entries
break glass at the window. Neither event reveals a survivor. The killer's first
2.2 seconds are an entry card, not a free search.

## Light and sound zones

- North-facing rooms have large windows and cool rain light.
- The media room, walk-in closet, inner baths, and pantry are deliberately dark
  and depend on the flashlight.
- Practical lights (fire, sconce, fridge, television, pool) create warm/cold
  contrast and a reason to approach or avoid a room.
- During the hunt many interior lights are dimmed or off (`hunt: true` on the
  fixtures that still burn). The killer's flashlight is a soft cone plus a small
  local pool, not a global reveal.
- Rain and wind intensity drift on a shared server weather cycle. The exterior
  rain density, streak speed, audio rain bed, and wind bed follow the same
  values; thunder spikes temporarily increase rain/wind targets. A thunder strike
  also produces a cold lightning exposure that lowers the darkness mask and
  briefly reveals the room, furniture, and bodies. Heavy rain shortens the next
  strike interval; a sudden downpour pulls it forward.
- Sound is routed through the door graph. A closed door makes an adjacent room
  legible but muffled; an opening makes it immediate. The garage, laundry, and
  kitchen have machine/pipe tags that the distraction director can exploit.

## Route design and risk

The map is built around three kinds of movement:

- **Safe loops:** gallery → foyer → living → dining → back hall, or kitchen →
  breakfast → corridor. These let a survivor reposition without crossing the
  widest sightlines.
- **Committed corridors:** the long west corridor and east hall have few exits.
  Entering them is a decision to be heard.
- **Dead ends:** master bath, walk-in closet, study, bedrooms, garage. These
  contain the strongest spots and the worst escape routes.

The secret bookcase between the library and east hall creates a route that is
not visible on the minimap until it is used. It makes the east wing feel larger
than its geometry and gives a survivor a reason to risk the library.

## Visual authorship

The client paints the mansion into an offscreen canvas at load: floorboards,
tile, rugs, furniture silhouettes, curtains, windows, doors, wall trim, and
room-specific clutter. Lighting, rain, dust, lightning, characters, and effects
are drawn dynamically over it. This keeps the house stable and detailed without
shipping a bitmap floor plan.

## Level rules for future edits

1. Never place a hiding spot's approach point inside another room or solid
   furniture.
2. Never make a room reachable only by a spot interaction.
3. Preserve at least two routes between the central core and each wing.
4. New killer windows need an interior spawn point and an exterior window id.
5. Run `bun run test` after any change to rooms, walls, doors, furniture, spots,
   lights, or entries. The all-map reachability test is the contract for every
   location, not only the residence.
