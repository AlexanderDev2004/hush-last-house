import { makeMap, type RoomSeed } from "./build.ts";

const room = (
  id: string, name: string, x: number, y: number, w: number, h: number,
  kit: RoomSeed["kit"], tags: string[] = [], huntLight?: RoomSeed["huntLight"],
): RoomSeed => ({ id, name, x, y, w, h, kit, tags, huntLight });

/**
 * MERIDIAN OFFICES
 *
 * A stripped-out floor of a corporate building. The open-plan centre has no
 * private corners; the meeting rooms and executive offices are where sound
 * becomes a guess. A single corridor connects both rows.
 */
export const OFFICE_MAP = makeMap({
  id: "office",
  name: "Meridian Offices",
  subtitle: "A floor with no one left to answer",
  description: "An empty office floor of glass meeting rooms, a silent server closet, and a corridor that gives every sound away.",
  size: "medium",
  theme: "office",
  timings: {
    prepSeconds: 90,
    huntSeconds: 260,
    practicePrepSeconds: 50,
    practiceHuntSeconds: 195,
  },
  spawnRoom: "corridor",
  rooms: [
    room("lobby", "Lobby", 200, 200, 500, 700, "lobby",
      ["phone", "clock", "echo", "shadow", "door", "glass", "window"], "dim"),
    room("reception", "Reception", 700, 200, 300, 700, "office",
      ["phone", "clock", "glass", "chair", "picture"]),
    room("open_office", "Open Office", 1000, 200, 800, 700, "openoffice",
      ["chair", "phone", "radio", "footsteps", "clock", "echo"], "dim"),
    room("meeting", "Meeting Room", 1800, 200, 350, 700, "meeting",
      ["tv", "glass", "chair", "phone", "clock", "radio"]),
    room("boardroom", "Boardroom", 2150, 200, 650, 700, "meeting",
      ["tv", "glass", "chair", "phone", "curtains", "clock", "radio"]),
    room("corridor", "Central Corridor", 200, 900, 2600, 140, "hall",
      ["door", "clock", "picture", "shadow"], "dim"),
    room("breakroom", "Break Room", 200, 1040, 500, 460, "kitchen",
      ["washer", "water", "tv", "phone", "radio", "glass"]),
    room("server", "Server Room", 700, 1040, 400, 460, "server",
      ["tv", "radio", "glass", "pipe", "phone", "clock"]),
    room("it", "IT Office", 1100, 1040, 400, 460, "office",
      ["clock", "phone", "radio", "chair", "study"]),
    room("exec1", "Executive Office", 1500, 1040, 400, 460, "office",
      ["curtains", "music", "phone", "clock", "picture", "chair"]),
    room("exec2", "Corner Office", 1900, 1040, 400, 460, "office",
      ["curtains", "music", "phone", "clock", "picture", "radio"]),
    room("archive", "Archive", 2300, 1040, 250, 460, "records",
      ["storage", "picture", "clock", "radio"]),
    room("records", "Records Room", 2550, 1040, 250, 460, "records",
      ["storage", "clock", "phone", "pipe"]),
  ],
  links: [
    { a: "lobby", b: "reception" },
    { a: "reception", b: "open_office", kind: "opening" },
    { a: "open_office", b: "meeting", kind: "opening" },
    { a: "meeting", b: "boardroom", kind: "opening" },
    { a: "breakroom", b: "server" },
    { a: "server", b: "it" },
    { a: "it", b: "exec1" },
    { a: "exec1", b: "exec2" },
    { a: "exec2", b: "archive" },
    { a: "archive", b: "records" },
    { a: "lobby", b: "corridor", kind: "opening" },
    { a: "reception", b: "corridor" },
    { a: "open_office", b: "corridor", kind: "opening" },
    { a: "meeting", b: "corridor" },
    { a: "boardroom", b: "corridor" },
    { a: "breakroom", b: "corridor", kind: "opening" },
    { a: "server", b: "corridor" },
    { a: "it", b: "corridor" },
    { a: "exec1", b: "corridor" },
    { a: "exec2", b: "corridor" },
    { a: "archive", b: "corridor" },
    { a: "records", b: "corridor" },
  ],
  exits: [
    { roomId: "lobby", side: "w", label: "The lobby revolving door", at: 0.55 },
    { roomId: "boardroom", side: "n", label: "The boardroom terrace door", at: 0.68 },
    { roomId: "breakroom", side: "s", label: "The staff stair door" },
    { roomId: "breakroom", side: "w", label: "The fire exit", at: 0.3 },
    { roomId: "records", side: "e", label: "The records service door" },
    { roomId: "open_office", side: "n", label: "A broken window", at: 0.3, kind: "slider" },
  ],
});
